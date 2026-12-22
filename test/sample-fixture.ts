import type { Draft } from '@/domains/work-items/core/ports/writes';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { cookieLayout, cookieSettings } from '@/domains/work-items/infrastructure/cookie-settings';
import { sampleIdentity } from '@/platform/authentication/sample';
import type { Fixture, Ids, Role } from './contracts/fixture';

export const ids: Ids = {
  product: 'visuals', multipart: 'RQ-156', project: 'studio', otherProject: 'mobile',
  request: 'RQ-142', waiting: 'RQ-133', reviewed: 'RQ-133', activeMatch: 'RQ-144', pastMatch: 'RQ-101', nearby: 'RQ-141',
  root: 'views', area: 'cards', destination: 'detail', missing: crypto.randomUUID(),
};
export const request = ids.waiting;
export const draft: Draft = { kind: 'Request', title: 'Show the rate', text: 'On the new card',
  areas: [ids.area] };

export function sampleFixture(): Fixture {
  const jar = new Map<string, { value: string }>();
  const storage = async () => ({
    get: (key: string) => jar.get(key),
    set: (key: string, value: string) => jar.set(key, { value }),
  });
  let revoked = false;
  const op = () => crypto.randomUUID();
  async function connect(role: Role = 'requester', key = ids.product) {
    const identity = sampleIdentity(role);
    if (role === 'requester' && revoked) {
      const { person } = await identity.current();
      identity.current = async () => ({ ...await sampleIdentity('viewer').current(), person });
    }
    const place = await resolvePlace(key, identity);
    return {
      ...place, settings: cookieSettings(storage, place.me.person.id, key, place.areas),
      layout: cookieLayout(storage, place.me.person.id),
    };
  }
  return {
    ids, connect, op, scripted: true,
    async reset() { resetSample(); revoked = false; jar.clear(); },
    async revoke() { revoked = true; },
    async emit() { await (await connect()).writes.note(op(), ids.request, 'Updated'); },
  };
}
