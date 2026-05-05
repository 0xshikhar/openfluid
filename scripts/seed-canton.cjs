const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { OpenFluidClient } = require(path.resolve(process.cwd(), 'sdk'));
const DAR_PATH = path.resolve(process.cwd(), 'contracts/.daml/dist/openfluid-0.1.0.dar');
const OPENFLUID_PACKAGE_ID = (() => {
  const entries = execFileSync('unzip', ['-Z1', DAR_PATH], { encoding: 'utf8' });
  const match = entries.match(/^openfluid-0\.1\.0-([a-f0-9]{64})\//m);
  if (!match) {
    throw new Error(`Unable to determine the OpenFluid package ID from ${DAR_PATH}`);
  }
  return match[1];
})();

const baseUrl = (process.env.CANTON_JSON_API_URL || process.env.CANTON_URL || 'http://127.0.0.1:7575').replace(/\/+$/, '');
const token = process.env.CANTON_LEDGER_TOKEN || process.env.CANTON_TOKEN || 'not-safe-for-production';
const operatorUserId = process.env.OPENFLUID_OPERATOR_USER_ID || 'openfluid-operator-user';
const sharedUserId = process.env.OPENFLUID_LEDGER_USER_ID || 'openfluid-dev-user';
const operatorPartyHint = process.env.OPENFLUID_OPERATOR_PARTY_HINT || 'OpenFluidOperator';
const receiverPartyHint = process.env.OPENFLUID_RECEIVER_PARTY_HINT || 'Alice';
const packageName = 'openfluid';
const packageVersion = '0.1.0';
const asset = process.env.OPENFLUID_SEED_ASSET || 'USD';
const subscriptionAsset = process.env.OPENFLUID_SUBSCRIPTION_ASSET || 'USDC';
const seedStreamId = process.env.OPENFLUID_SEED_STREAM_ID || 'seed-stream-001';
const seedPoolId = process.env.OPENFLUID_SEED_POOL_ID || 'payroll-pool-001';
const subscriptionStreamId = process.env.OPENFLUID_SUBSCRIPTION_STREAM_ID || 'subscription-demo-pro-api';
const subscriptionFlowRatePerHour = process.env.OPENFLUID_SUBSCRIPTION_FLOW_RATE_PER_HOUR || '10';
const subscriptionDeposit = process.env.OPENFLUID_SUBSCRIPTION_DEPOSIT || '100.0';

async function json(pathname, init = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Canton request failed (${response.status}): ${await response.text()}`);
  }

  return response.json();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getParticipantNamespace() {
  const participant = await json('/v2/parties/participant-id', { method: 'GET' });
  return participant.participantId.split('::')[1] || participant.participantId;
}

async function findTokenContractId(client, owner, tokenAsset) {
  const tokens = await client.query('OpenFluid.StreamToken', { owner, asset: tokenAsset });
  return tokens[0]?.contractId ?? null;
}

async function ensureTokenContractId(client, params) {
  const existingContractId = await findTokenContractId(client, params.owner, params.asset);
  if (existingContractId) {
    return existingContractId;
  }

  const created = await client.tokens.wrap(params);
  return created.contractId;
}

async function ensureStreamAgreement(client, params) {
  const existing = await client.streams.get(params.streamId);
  if (existing) {
    if (existing.status === 'StreamPaused') {
      const resumed = await client.streams.resume(params.streamId);
      return resumed ?? existing;
    }

    return existing;
  }

  return client.streams.create(params);
}

async function getConnectedSynchronizerId() {
  const configured = process.env.OPENFLUID_SYNCHRONIZER_ID;
  if (configured) {
    return configured;
  }

  for (let attempt = 1; attempt <= 120; attempt += 1) {
    try {
      const response = await json('/v2/state/connected-synchronizers', { method: 'GET' });
      const synchronizerId = response?.connectedSynchronizers?.[0]?.synchronizerId;
      if (synchronizerId) {
        return synchronizerId;
      }
    } catch {
      // Keep retrying until the participant finishes connecting.
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('Timed out waiting for a connected synchronizer');
}

async function allocateParty(partyIdHint, synchronizerId) {
  const namespace = await getParticipantNamespace();
  try {
    const existing = await json(`/v2/parties/party?parties=${partyIdHint}::${namespace}`, {
      method: 'GET',
    });
    const party = existing?.partyDetails?.[0]?.party;
    if (party) {
      return party;
    }
  } catch {
    // fall through to allocation
  }

  const partyResponse = await json('/v2/parties', {
    method: 'POST',
    body: JSON.stringify({
      partyIdHint,
      identityProviderId: '',
      synchronizerId,
    }),
  });

  const party = partyResponse?.partyDetails?.party;
  if (!party) {
    throw new Error(`Failed to allocate party for ${partyIdHint}`);
  }

  return party;
}

async function ensureSharedUser(userId, primaryParty, parties) {
  try {
    const existingUser = await json(`/v2/users/${encodeURIComponent(userId)}`, { method: 'GET' });
    if (existingUser?.user?.primaryParty) {
      return existingUser.user.primaryParty;
    }
  } catch {
    // create below
  }

  await json('/v2/users', {
    method: 'POST',
    body: JSON.stringify({
      user: {
        id: userId,
        primaryParty,
        isDeactivated: false,
        identityProviderId: '',
      },
      rights: parties.flatMap((party) => ([
        {
          kind: {
            CanActAs: {
              value: {
                party,
              },
            },
          },
        },
        {
          kind: {
            CanReadAs: {
              value: {
                party,
              },
            },
          },
        },
      ])),
    }),
  });

  return primaryParty;
}

async function waitForSeedReadiness(client) {
  let lastError;

  for (let attempt = 1; attempt <= 120; attempt += 1) {
    try {
      await Promise.all([client.streams.get(seedStreamId), client.pools.get(seedPoolId)]);
      return;
    } catch (error) {
      lastError = error;
      await sleep(1000);
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError || 'unknown error');
  throw new Error(`Timed out waiting for OpenFluid package readiness: ${reason}`);
}

async function ensureOpenFluidPackageVetted(synchronizerId) {
  await json('/v2/package-vetting', {
    method: 'POST',
    body: JSON.stringify({
      dryRun: false,
      synchronizerId,
      changes: [
        {
          operation: {
            Vet: {
              value: {
                packages: [
                  {
                    packageId: OPENFLUID_PACKAGE_ID,
                    packageName,
                    packageVersion,
                  },
                ],
              },
            },
          },
        },
      ],
    }),
  });
}

async function seed() {
  const synchronizerId = await getConnectedSynchronizerId();
  await sleep(5000);
  const operatorParty = await allocateParty(operatorPartyHint, synchronizerId);
  const receiverParty = await allocateParty(receiverPartyHint, synchronizerId);
  await ensureSharedUser(sharedUserId, operatorParty, [operatorParty, receiverParty]);

  const operatorClient = new OpenFluidClient({
    participantUrl: baseUrl,
    party: operatorParty,
    userId: sharedUserId,
    token,
    operatorParty,
  });
  const subscriberClient = new OpenFluidClient({
    participantUrl: baseUrl,
    party: receiverParty,
    userId: sharedUserId,
    token,
    operatorParty,
  });

  await waitForSeedReadiness(operatorClient);
  await ensureOpenFluidPackageVetted(synchronizerId);
  await waitForSeedReadiness(operatorClient);

  const payrollOperatorTokenCid = await ensureTokenContractId(operatorClient, {
    asset,
    initialBalance: '100.0',
    issuer: operatorParty,
    owner: operatorParty,
    observers: [receiverParty],
  });

  const payrollReceiverTokenCid = await ensureTokenContractId(operatorClient, {
    asset,
    initialBalance: '50.0',
    issuer: operatorParty,
    owner: receiverParty,
    observers: [operatorParty],
  });

  const payrollStream = await ensureStreamAgreement(operatorClient, {
    streamId: seedStreamId,
    receiver: receiverParty,
    asset,
    flowRatePerSecond: '0.001000000000000000',
    senderTokenCid: payrollOperatorTokenCid,
    receiverTokenCid: payrollReceiverTokenCid,
  });

  let payrollPool = await operatorClient.pools.get(seedPoolId);
  if (!payrollPool) {
    payrollPool = await operatorClient.pools.create({
      poolId: seedPoolId,
      asset,
      flowRatePerSecond: '0.004000000000000000',
      adminTokenCid: payrollStream.senderTokenCid,
    });
  }

  const payrollMembers = await operatorClient.pools.getMembers(seedPoolId);
  let payrollMembership = payrollMembers.find((member) => member.member === receiverParty);
  if (!payrollMembership) {
    payrollMembership = await operatorClient.pools.addMember(seedPoolId, {
      memberParty: receiverParty,
      units: '10.000000000000000000',
      memberTokenCid: payrollStream.receiverTokenCid,
    });
  }

  const subscriptionSenderTokenCid = await ensureTokenContractId(operatorClient, {
    asset: subscriptionAsset,
    initialBalance: '250.0',
    issuer: operatorParty,
    owner: receiverParty,
    observers: [operatorParty],
  });

  const subscriptionReceiverTokenCid = await ensureTokenContractId(operatorClient, {
    asset: subscriptionAsset,
    initialBalance: '100.0',
    issuer: operatorParty,
    owner: operatorParty,
    observers: [receiverParty],
  });

  const subscriptionStream = await ensureStreamAgreement(subscriberClient, {
    streamId: subscriptionStreamId,
    receiver: operatorParty,
    asset: subscriptionAsset,
    flowRatePerSecond: (Number(subscriptionFlowRatePerHour) / 3600).toFixed(10),
    deposit: Number(subscriptionDeposit).toFixed(10),
    senderTokenCid: subscriptionSenderTokenCid,
    receiverTokenCid: subscriptionReceiverTokenCid,
  });

  return {
    seeded: true,
    synchronizerId,
    operatorParty,
    receiverParty,
    operatorToken: payrollOperatorTokenCid,
    receiverToken: payrollReceiverTokenCid,
    streamId: payrollStream.streamId,
    poolId: payrollPool.poolId,
    membershipId: payrollMembership.contractId,
    subscriptionAsset,
    subscriptionStreamId: subscriptionStream.streamId,
  };
}

seed()
  .then((result) => {
    console.log(JSON.stringify(result, null, 2));
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
