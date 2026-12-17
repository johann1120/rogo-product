import { expect, it, vi } from 'vitest';
import { authorizeSite, hostFor, sessionProof } from '@/platform/connection/host';
import type { connection } from '@/platform/connection/connection';

const env = {
  PRODUCT_HOSTED: '1', PRODUCT_HOST: 'work.example', PRODUCT_CUSTOMER: 'Example',
  PRODUCT_DATA: 'core', CORE_API_URL: 'https://core.example',
  CORE_CA_FILE: 'ca', CORE_CLIENT_KEY_FILE: 'key', CORE_CLIENT_CERT_FILE: 'cert',
};
const origin = 'https://work.example';
const base = { host: env.PRODUCT_HOST, 'cf-access-jwt-assertion': 'test-user' };
const host = hostFor(new Headers(base), env)!;
const me = { site: { name: 'Example', link: origin }, places: [{ role: 'requester' }] };
const connect = vi.fn(async () => ({ call: async () => ({ data: me }) })) as unknown as typeof connection;

it('requires exact hosted authority and credential binding', () => {
  expect(host.config.cert).toBe('cert');
  expect(hostFor(new Headers(), {})).toBeUndefined();
  for (const extra of Array.of<Record<string,string>>({host:'other.example'}, {'x-forwarded-host':'other.example'}, {'x-forwarded-proto':'http'})) {
    expect(() => hostFor(new Headers({...base,...extra}), env)).toThrow();
  }
  for (const extra of [{ PRODUCT_HOST: '' }, { PRODUCT_CUSTOMER: '' }, { PRODUCT_DATA: 'sample' }, { CORE_LOCAL_TOKEN_FILE: 'dev' }]) {
    expect(() => hostFor(new Headers(base), {...env,...extra})).toThrow();
  }
});

it('binds a write to both origin and current session', async () => {
  const proof = await authorizeSite(new Request(origin, {headers:base}),host,connect);
  const post = (extra: Record<string,string>) => authorizeSite(new Request(origin, {method:'POST',headers:{...base,origin,'x-rogo-write':proof,...extra}}),host,connect);
  await expect(post({})).resolves.toBe(proof);
  await expect(post({origin:'https://other.example'})).rejects.toThrow();
  await expect(post({'x-rogo-write':''})).rejects.toThrow();
  await expect(post({'x-rogo-write':sessionProof(origin,'another')})).rejects.toThrow();
});

it('fails closed when Core fails or the service identity points to a different site', async () => {
  const get = new Request(origin,{headers:base});
  await expect(authorizeSite(get, {...host,name:'Other'},connect)).rejects.toThrow();
  await expect(authorizeSite(get, {...host,origin:'https://other.example'},connect)).rejects.toThrow();
  await expect(authorizeSite(get,host,async () => {throw new Error('timeout');})).rejects.toThrow();
  await expect(authorizeSite(new Request(origin),host,connect)).rejects.toThrow();
});
