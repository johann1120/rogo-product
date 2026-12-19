import { connection } from '@/platform/connection/connection';
import { corePlace } from '@/app/core-place';
import type { Role } from '../contracts/fixture';
import { fakeCore } from './fake-core';

export const config = { data: 'core', origin: 'https://core.test', cert: 'cert', key: 'key', ca: 'ca' } as const;

export function coreFixture(core = fakeCore(), fetch = core.fetch) {
  const { ids } = core;
  function client(role: Role = 'requester') {
    return connection(config, new Headers({ 'cf-access-jwt-assertion': core.token(role) }),
      { fetch, log: () => undefined, timeoutMs: 40 });
  }
  return {
    ...core, client, scripted: true, op: () => crypto.randomUUID(),
    async connect(role?: Role, productId = ids.product) {
      return corePlace(await client(role), productId);
    },
  };
}
