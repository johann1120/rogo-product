import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { connection } from '@/platform/connection/connection';

const config = { data: 'core', origin: 'https://core.test', cert: 'cert', key: 'key', ca: 'ca' } as const;
const assertion = 'cf-access-jwt-assertion';

it('keeps the configuration and TLS transport out of client modules', async () => {
  for (const file of await readdir('src', { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue;
    const text = await readFile(join('src', file), 'utf8');
    if (/^\s*['"]use client['"]/.test(text)) expect(text, file).not.toMatch(/platform\/connection|CORE_[A-Z_]+|PRODUCT_DATA/);
  }
});

it('binds tokens once per request and logs only the route, status and correlation id', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'token-'));
  const tokenFile = join(dir, 'person');
  try {
    await writeFile(tokenFile, 'local-person\n');
    const log = vi.fn();
    const seen: string[] = [];
    const send: typeof fetch = async (_, init) => {
      seen.push(new Headers(init?.headers).get(assertion)!);
      return new Response(null, { status: 204, headers: { 'x-correlation-id': 'abc' } });
    };
    const bind = (headers: Headers) => connection({ ...config, tokenFile }, headers, { fetch: send, log });
    const [one, two] = await Promise.all([bind(new Headers()), bind(new Headers({ [assertion]: 'second' }))]);
    await writeFile(tokenFile, 'next');
    const three = await bind(new Headers());
    const save = (client: typeof one) => client.call('rememberPlace', { body: { productId: 'sensitive', projectId: null } });
    await Promise.all([save(one), save(two), save(one), save(three)]);
    expect(seen.sort()).toEqual(['local-person', 'local-person', 'next', 'second']);
    expect(log.mock.calls).toEqual(Array(4).fill([{ route: 'rememberPlace', status: 204, correlationId: 'abc' }]));
  } finally {
    await rm(dir, { recursive: true });
  }
});
