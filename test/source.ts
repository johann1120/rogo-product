import { vi } from 'vitest';
import type { Role } from './contracts/fixture';
import { fakeCore } from './core/fake-core';
import { ids as sampleIds } from './sample-fixture';
import { resetSample } from '@/app/sample-state';

const session = vi.hoisted(() => ({
  token: '', jar: new Map<string, { value: string }>(), send: vi.fn<typeof fetch>(),
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'cf-access-jwt-assertion': session.token }),
  cookies: async () => ({
    get: (key: string) => session.jar.get(key),
    set: (key: string, value: string) => session.jar.set(key, { value }),
  }),
}));

vi.mock('@/platform/connection/connection', async importOriginal => {
  const { connection } = await importOriginal<typeof import('@/platform/connection/connection')>();
  return {
    connection: (config: Parameters<typeof connection>[0], headers: Headers) =>
      connection(config, headers, { fetch: session.send, log: () => undefined }),
  };
});

export const sources = ['sample', 'core'] as const;
export type Source = typeof sources[number];

export function useSource(data: Source, role: Role = 'requester') {
  vi.stubEnv('PRODUCT_DATA', data);
  vi.stubEnv('CORE_API_URL', 'https://core.test');
  for (const key of ['CORE_CLIENT_CERT_FILE', 'CORE_CLIENT_KEY_FILE', 'CORE_CA_FILE']) vi.stubEnv(key, 'unused');
  const core = fakeCore();
  session.send.mockReset().mockImplementation(core.fetch);
  session.jar.clear();
  resetSample();
  function switchRole(next: Role) {
    vi.stubEnv('PRODUCT_SAMPLE_PERSON', next);
    session.token = core.token(next);
  }
  switchRole(role);
  const ids = data === 'core' ? core.ids : sampleIds;
  return { ids, switchRole, send: session.send, op: () => crypto.randomUUID() };
}
