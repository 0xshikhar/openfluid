const fs = require('node:fs');
const path = require('node:path');
const { credentials, Metadata, loadPackageDefinition } = require('@grpc/grpc-js');
const { loadSync } = require('@grpc/proto-loader');

const ROOT_DIR = process.cwd();
const DAR_PATH = path.resolve(ROOT_DIR, 'contracts/.daml/dist/openfluid-0.1.0.dar');
const PROTO_PATH = path.resolve(
  ROOT_DIR,
  '..',
  'canton/protobuf/participant/com/digitalasset/canton/participant/admin/v0/package_service.proto',
);
const INCLUDE_DIRS = [path.resolve(ROOT_DIR, '..', 'canton/protobuf')];
const PACKAGE_ID = process.env.CANTON_PACKAGE_ID || process.env.OPENFLUID_PACKAGE_ID;
const PARTICIPANT_URL = process.env.CANTON_ADMIN_API_URL || process.env.CANTON_PARTICIPANT_URL || 'http://localhost:10022';
const TOKEN = process.env.CANTON_LEDGER_TOKEN || process.env.CANTON_TOKEN || '';

function loadPackageApi() {
  const definition = loadSync(PROTO_PATH, {
    includeDirs: INCLUDE_DIRS,
    keepCase: false,
    longs: String,
    enums: String,
    defaults: true,
    arrays: true,
    objects: true,
    oneofs: true,
  });

  return loadPackageDefinition(definition);
}

function createClient() {
  const api = loadPackageApi();
  const service = api.com.digitalasset.canton.participant.admin.v0.PackageService;
  const url = new URL(PARTICIPANT_URL.startsWith('http') ? PARTICIPANT_URL : `http://${PARTICIPANT_URL}`);
  const client = new service(url.host, credentials.createInsecure());
  const metadata = new Metadata();
  if (TOKEN) {
    metadata.set('authorization', `Bearer ${TOKEN}`);
  }
  return { client, metadata };
}

function unary(client, method, request, metadata, deadlineMs = 15000) {
  return new Promise((resolve, reject) => {
    client[method](request, metadata, { deadline: Date.now() + deadlineMs }, (error, response) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(response);
    });
  });
}

async function main() {
  if (!PACKAGE_ID) {
    throw new Error('CANTON_PACKAGE_ID is required to upload the OpenFluid DAR');
  }

  if (!fs.existsSync(DAR_PATH)) {
    throw new Error(`DAR not found at ${DAR_PATH}`);
  }

  const { client, metadata } = createClient();
  const list = await unary(client, 'listPackages', { limit: 200 }, metadata);
  const installed = (list.packageDescriptions ?? []).some((entry) => entry.packageId === PACKAGE_ID);

  if (installed) {
    console.log(JSON.stringify({ uploaded: false, reason: 'already-installed', packageId: PACKAGE_ID }, null, 2));
    return;
  }

  const dar = fs.readFileSync(DAR_PATH);
  const upload = await unary(
    client,
    'uploadDar',
    {
      data: dar,
      filename: path.basename(DAR_PATH),
      vetAllPackages: true,
      synchronizeVetting: true,
    },
    metadata,
  );

  console.log(JSON.stringify({ uploaded: true, packageId: PACKAGE_ID, result: upload }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
