import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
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

if (import.meta.main) {
  const marker = randomUUID();
  execFileSync('pnpm', ['build'], {
    stdio: 'inherit',
    env: { ...process.env, CORE_CLIENT_KEY_FILE: marker },
  });
  console.log('Client bundles checked:', scanClient('.next', marker));
}
