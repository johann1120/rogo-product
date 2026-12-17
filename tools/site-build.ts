import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Embedding } from '../src/platform/customization/contracts/shell';

export function frameHeaders({ parent }: Embedding) {
  if (parent !== null) {
    const url = URL.parse(parent);
    if (!url || url.protocol !== 'https:' || url.origin !== parent || !url.hostname.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
      throw new Error('Expected one exact HTTPS parent');
    }
  }
  const rule = (source: string, origin: string) => ({
    source, headers: [{ key: 'Content-Security-Policy', value: 'frame-ancestors ' + origin }],
  });
  return [rule('/:path*', "'none'"), ...(parent ? [rule('/embed/:place/work', parent)] : [])];
}

export function siteBuild(customer?: string, clients = resolve('clients')) {
  if (customer && !/^[a-z0-9-]+\/customers\/[a-z0-9-]+$/.test(customer)) throw new Error('Invalid customer path');
  const folder = resolve(clients, customer || 'default');
  if (!existsSync(resolve(folder, 'config.ts'))) throw new Error('Missing customer configuration');
  const file = resolve(folder, 'embedding.json');
  return { folder, headers: frameHeaders(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { parent: null }) };
}
