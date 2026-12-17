import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { siteBuild } from './site-build.ts';

function copy(source, target) {
  cpSync(source, target, { recursive: true, filter(path) {
    if (path.endsWith('.spec.ts') || path.endsWith('.spec.tsx')) return false;
    return true;
  } });
}

export function buildCustomer(customer, output, clients = resolve('clients')) {
  const { folder, headers } = siteBuild(customer, clients);
  const stage = mkdtempSync(join(tmpdir(), 'rogo-product-build-'));
  try {
    for (const name of ['src', 'next.config.ts', 'package.json', 'tsconfig.json', 'tools/site-build.ts']) {
      copy(resolve(name), join(stage, name));
    }
    copy(join(clients, 'default'), join(stage, 'clients/default'));
    if (customer) {
      const client = customer.split('/')[0];
      for (const name of readdirSync(join(clients, client))) {
        if (name !== 'customers') copy(join(clients, client, name), join(stage, 'clients', client, name));
      }
      copy(folder, join(stage, 'clients', customer));
    }
    symlinkSync(resolve('node_modules'), join(stage, 'node_modules'), 'dir');
    execFileSync(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'build', '--webpack'], {
      cwd: stage, stdio: 'inherit', env: { ...process.env, ROGO_CUSTOMER: customer || '' },
    });
    mkdirSync(output, { recursive: true });
    if (readdirSync(output).length) throw new Error('Choose an empty build directory');
    for (const name of readdirSync(join(stage, '.next'))) {
      if (['cache', 'types', 'diagnostics', 'trace', 'trace-build'].includes(name)) continue;
      copy(join(stage, '.next', name), join(output, '.next', name));
    }
    copy(join(stage, 'package.json'), join(output, 'package.json'));
    writeFileSync(join(output, 'next.config.mjs'),
      'export default { serverExternalPackages: ["undici"], experimental: {serverActions: {bodySizeLimit: "2100kb"}}, async headers() {return ' + JSON.stringify(headers) + '} };');
    for (const root of ['default', ...(customer ? [customer] : [])]) {
      const base = join(stage, 'clients', root);
      if (existsSync(join(base, 'public'))) copy(join(base, 'public'), join(output, 'public'));
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (import.meta.main) buildCustomer(process.argv[2], resolve(process.argv[3] || 'out'));
