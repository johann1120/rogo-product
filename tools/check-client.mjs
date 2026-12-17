import { buildCustomer } from './build-customer.mjs';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const keys = [
  'PRODUCT_DATA', 'CORE_API_URL', 'CORE_CLIENT_CERT_FILE', 'CORE_CLIENT_KEY_FILE',
  'CORE_CA_FILE', 'CORE_LOCAL_TOKEN_FILE',
];

export function scanClient(build, marker) {
  if (!marker || !readFileSync(join(build, 'BUILD_ID'), 'utf8').trim()) throw new Error('Missing build or marker');
  const root = join(build, 'static');
  let count = 0;
  for (const path of readdirSync(root, { recursive: true })) {
    if (!/\.(?:m?js|css|map|json)$/.test(path)) continue;
    const contents = readFileSync(join(root, path), 'utf8');
    if ([...keys, marker].some(value => contents.includes(value))) {
      throw new Error('Server configuration exposed in ' + path);
    }
    if (/\.m?js$/.test(path)) count++;
  }
  if (!count) throw new Error('No client JavaScript in build output');
  return count;
}

export function scanPackage(root, own, other) {
  const found = new Set();
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error('Unexpected link in package');
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const bytes = readFileSync(path);
    if (path.includes(other) || bytes.includes(other)) throw new Error('Sibling content in ' + path);
    if (bytes.includes(own)) {
      if (path.includes('/.next/server/')) found.add('server');
      if (path.includes('/.next/static/')) found.add('style');
      if (path.includes('/public/')) found.add(entry.name);
    }
  }
  for (const asset of ['server', 'style', 'brand.woff2', 'logo.png']) {
    if (!found.has(asset)) throw new Error('Missing customer ' + asset);
  }
}

function fixture(clients, name, marker) {
  const customer = 'example/customers/' + name;
  const root = join(clients, customer);
  mkdirSync(join(root, 'public'), { recursive: true });
  writeFileSync(join(root, 'config.ts'), "import './theme.css'; import { name } from './server'; export const selected = { customer: name, settings: { navigation: name } };");
  writeFileSync(join(root, 'server.ts'), "export const name = '" + marker + "';");
  writeFileSync(join(root, 'theme.css'), ':root{--brand:"' + marker + '"}');
  for (const asset of ['brand.woff2', 'logo.png']) writeFileSync(join(root, 'public', asset), Buffer.from([0, 255, ...Buffer.from(marker)]));
  return customer;
}

if (import.meta.main) {
  const root = mkdtempSync(join(tmpdir(), 'product-check-'));
  const clients = join(root, 'clients');
  const marker = randomUUID();
  process.env.CORE_CLIENT_KEY_FILE = marker;
  try {
    cpSync('clients/default', join(clients, 'default'), { recursive: true });
    const a = randomUUID();
    const b = randomUUID();
    const first = fixture(clients, 'first', a);
    const second = fixture(clients, 'second', b);
    for (const [customer, own, other] of [[first, a, b], [second, b, a], ['', '', '']]) {
      const output = join(root, customer || 'default');
      buildCustomer(customer, output, clients);
      if (own) scanPackage(output, own, other);
      console.log(customer || 'default', scanClient(join(output, '.next'), marker), 'bundles checked');
    }
    const ncr = 'soltech/customers/ncr';
    if (existsSync('clients/' + ncr + '/config.ts')) {
      const output = join(root, 'ncr');
      buildCustomer(ncr, output);
      console.log('NCR', scanClient(join(output, '.next'), marker), 'bundles checked');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
