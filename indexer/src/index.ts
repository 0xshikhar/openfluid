import { LedgerClient } from '@openfluid/sdk';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BalanceService } from './services/balance';
import { SimpleCache } from './services/cache';
import { QueryService } from './services/query';
import { createApp } from './app';

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;

  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;

    const key = match[1];
    if (process.env[key] !== undefined) continue;

    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(resolve(process.cwd(), '..', '.env.local'));
loadEnvFile(resolve(process.cwd(), '..', '.env'));
loadEnvFile(resolve(process.cwd(), '.env.local'));
loadEnvFile(resolve(process.cwd(), '.env'));

function unique(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function isGrpcPortUrl(url: string): boolean {
  // 6865 is gRPC ledger, 10021/10022 are ledger/admin APIs.
  return /:(6865|10021|10022)(\/|$)/.test(url);
}

function buildCantonCandidates(): string[] {
  const envCandidates = unique([
    process.env.CANTON_JSON_API_URL,
    process.env.CANTON_URL,
    process.env.CANTON_PARTICIPANT_URL,
  ]);

  if (envCandidates.length > 0) {
    const first = envCandidates[0];
    const derived: string[] = [];
    if (first.startsWith('http://localhost:7575')) {
      derived.push('https://localhost:7575', 'http://127.0.0.1:7575', 'https://127.0.0.1:7575');
    } else if (first.startsWith('https://localhost:7575')) {
      derived.push('http://localhost:7575', 'http://127.0.0.1:7575', 'https://127.0.0.1:7575');
    } else if (first.startsWith('http://127.0.0.1:7575')) {
      derived.push('http://localhost:7575', 'https://localhost:7575', 'https://127.0.0.1:7575');
    } else if (first.startsWith('https://127.0.0.1:7575')) {
      derived.push('http://localhost:7575', 'https://localhost:7575', 'http://127.0.0.1:7575');
    }

    return unique([...envCandidates, ...derived]);
  }

  return [
    'http://localhost:7575',
    'https://localhost:7575',
    'http://127.0.0.1:7575',
    'https://127.0.0.1:7575',
  ];
}

async function probeCantonJsonApi(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url.replace(/\/+$/, '')}/v2/state/ledger-end`, {
      signal: AbortSignal.timeout(3000),
      headers: { 
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.CANTON_LEDGER_TOKEN ?? process.env.CANTON_TOKEN ?? 'not-safe-for-production'}`,
      },
      redirect: 'follow',
    });

    return response.ok || response.status === 401 || response.status === 403;
  } catch {
    return false;
  }
}

async function fetchJson<T>(url: string, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${await response.text()}`);
  }

  return (await response.json()) as T;
}

async function resolveOperatorParty(participantUrl: string, token: string): Promise<string> {
  const configured = process.env.OPENFLUID_OPERATOR_PARTY ?? 'OpenFluidOperator';
  if (configured.includes('::')) {
    return configured;
  }

  try {
    const participant = await fetchJson<{ participantId: string }>(`${participantUrl}/v2/parties/participant-id`, token);
    const namespace = participant.participantId.split('::')[1] || participant.participantId;
    const partyDetails = await fetchJson<{ partyDetails?: Array<{ party?: string }> }>(
      `${participantUrl}/v2/parties/party?parties=${configured}::${namespace}`,
      token,
    );
    const resolved = partyDetails.partyDetails?.[0]?.party ?? partyDetails.partyDetails?.[0]?.party;
    if (resolved) {
      return resolved;
    }
  } catch {
    // Fall back to the configured hint if the lookup is unavailable.
  }

  return configured;
}

async function resolveCantonJsonApiUrl(): Promise<{ participantUrl: string; reachable: boolean; candidates: string[] }> {
  const envUrl = process.env.CANTON_JSON_API_URL;
  if (envUrl) {
    const participantUrl = envUrl.replace(/\/+$/, '');
    return { participantUrl, reachable: await probeCantonJsonApi(participantUrl), candidates: [participantUrl] };
  }

  const candidates = buildCantonCandidates().filter(c => !isGrpcPortUrl(c));
  for (const candidate of candidates) {
    if (await probeCantonJsonApi(candidate)) {
      return { participantUrl: candidate.replace(/\/+$/, ''), reachable: true, candidates };
    }
  }

  if (candidates.length > 0) {
    return { participantUrl: candidates[0].replace(/\/+$/, ''), reachable: false, candidates };
  }

  return {
    participantUrl: 'http://localhost:7575',
    reachable: false,
    candidates,
  };
}

async function main() {
  const { participantUrl, reachable, candidates } = await resolveCantonJsonApiUrl();
  const token = process.env.CANTON_LEDGER_TOKEN ?? process.env.CANTON_TOKEN ?? '';
  const party = await resolveOperatorParty(participantUrl, token);
  const port = Number(process.env.PORT ?? process.env.INDEXER_PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';

  if (!reachable) {
    console.warn(
      [
        'No Canton JSON API endpoint was reachable at startup.',
        `Tried: ${candidates.join(', ')}`,
        'Starting OpenFluid in offline mode. Data routes will return 503 until Canton is reachable.',
        'Set CANTON_JSON_API_URL to the HTTP JSON API for your participant node.',
        'Do not point the indexer at gRPC ports such as 6865, 10021, or 10022.',
      ].join(' '),
    );
  }

  if (!token) {
    // The API can still boot in local mock mode, but the caller should wire a real token for Canton access.
    // Keeping this as a warning instead of a hard failure makes local scaffolding easier.
    console.warn('CANTON_LEDGER_TOKEN is not set; Canton requests will fail until configured.');
  }

  const ledger = new LedgerClient({
    participantUrl,
    token,
    userId: process.env.OPENFLUID_OPERATOR_USER_ID ?? process.env.OPENFLUID_LEDGER_USER_ID ?? 'openfluid-operator-user',
  });

  const query = new QueryService(ledger, party);
  const balance = new BalanceService(query);
  const cache = SimpleCache.seconds<unknown>(5);
  const app = createApp({ query, balance, cache });

  app.listen(port, host, () => {
    console.log(`OpenFluid API running on port ${port}`);
    console.log(`OpenFluid API host: ${host}`);
    console.log(`Canton participant: ${participantUrl}`);
    console.log(`Operator party: ${party}`);
  });
}

main().catch((error) => {
  console.error('Failed to start OpenFluid indexer:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
