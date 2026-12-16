import { expect, it, vi } from 'vitest';
import { connection } from '@/platform/connection/connection';
import { readSiteEvents } from '@/shared/core-api';

const config = { data: 'core', origin: 'https://core.test', cert: 'cert', key: 'key', ca: 'ca' } as const;
const header = 'cf-access-jwt-assertion';
const incoming = new Headers({ [header]: 'person', cookie: 'private', authorization: 'private' });
const params = { productId: 'p', id: 'r' };
const log = () => undefined;

it('refuses a missing identity before loading TLS material or calling Core', async () => {
  const send = vi.fn();
  await expect(connection(config, new Headers(), { fetch: send })).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  expect(send).not.toHaveBeenCalled();
});

it('forwards the same assertion to JSON, bytes and stream, without forwarding other headers', async () => {
  const seen: Request[] = [];
  const file = { id: 'f', name: 'p.png', contentType: 'image/png', bytes: 1, createdAt: 'now' };
  const client = await connection(config, incoming, {
    log,
    fetch: async (input, init) => {
      const request = new Request(input, init);
      seen.push(request);
      if (request.url.endsWith('/events')) return new Response(null, { status: 403 });
      if (request.method === 'POST') return Response.json({ data: file });
      if (request.method === 'PUT') return new Response(null, { status: 204 });
      return new Response('a');
    },
  });
  await client.call('rememberPlace', { body: { productId: 'p', projectId: null } });
  await client.upload({ params, data: new Uint8Array([1]), query: { name: file.name, contentType: file.contentType } });
  await client.download({ params });
  const signal = new AbortController().signal;
  await readSiteEvents(client.stream, { productId: 'p', signal, onEvent: vi.fn(), onReread: vi.fn() });
  expect(seen).toHaveLength(4);
  for (const request of seen) {
    expect(request.headers.get(header)).toBe('person');
    expect(request.headers.has('cookie')).toBe(false);
    expect(request.headers.has('authorization')).toBe(false);
    expect(request.redirect).toBe('error');
  }
});

it('limits a call but leaves the held stream on its own signal', async () => {
  const client = await connection(config, incoming, {
    log, timeoutMs: 5,
    fetch: async (_, init) => new Promise<Response>((_, reject) => {
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
    }),
  });
  await expect(client.call('me')).rejects.toMatchObject({ code: 'UNAVAILABLE', cause: { cause: { name: 'TimeoutError' } } });
  const controller = new AbortController();
  const stream = client.stream.fetch!(config.origin, { signal: controller.signal });
  await new Promise(resolve => setTimeout(resolve, 15));
  controller.abort();
  await expect(stream).rejects.toMatchObject({ name: 'AbortError' });
});

it('maps unreadable replies and file failures to Product errors', async () => {
  const client = await connection(config, incoming, { log, fetch: async () => Response.json({ data: {} }) });
  await expect(client.call('me')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  await expect(connection(config, incoming)).rejects.toMatchObject({ code: 'UNAVAILABLE', cause: { code: 'ENOENT' } });
});
