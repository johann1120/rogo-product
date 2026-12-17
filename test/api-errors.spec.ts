import { expect, it } from 'vitest';
import { apiAreas } from '@/domains/areas/infrastructure/api/areas';
import { SITE_ERROR_CODES } from '@/shared/core-api';
import { attempt } from '@/shared/primitives/errors';
import { coreFixture } from './core/fixture';
import { fakeCore } from './core/fake-core';

const retryAt = '2026-12-16T04:00:00Z';
const failures = [
  ...SITE_ERROR_CODES.map(code => ({
    name: code, code, send: async () => Response.json({ error: { code, message: 'sensitive', retryAt } }, { status: 400 }),
  })),
  { name: 'malformed', code: 'UNAVAILABLE', send: async () => Response.json({ data: null }) },
  { name: 'timeout', code: 'UNAVAILABLE', send: async (_: unknown, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))) },
];

it.each(failures)('turns $name into a safe page state through each adapter', async ({ code, send }) => {
  const core = fakeCore();
  let fail = false;
  const fixture = coreFixture(core, (input, init) => fail ? send(input, init) : core.fetch(input, init));
  const place = await fixture.connect('owner');
  const areas = apiAreas((await fixture.client('owner')).call, place.place);
  fail = true;
  const actions: Record<string, () => Promise<unknown>> = {
    person: () => place.identity.current(),
    areas: () => areas.tree(),
    settings: () => place.settings.read(),
    events: () => place.events.after(place.cursor),
    work: () => place.work.list(),
    writes: () => place.writes.note(fixture.op(), core.ids.request, 'New note'),
    files: () => place.files.read(core.ids.request, core.ids.missing),
    areaWrites: () => place.areaWrites.apply({ kind: 'add', parentId: core.ids.area, name: 'Small', version: 1, operationId: fixture.op() }),
    intake: () => place.intake.read(core.ids.waiting),
    assistant: () => place.assistant.history(),
    progress: () => place.progress.workflows(core.ids.request),
  };
  for (const [name, action] of Object.entries(actions)) {
    const { error } = await attempt(action);
    expect(error, name).toMatchObject({ code, ...(code === 'LIMIT_REACHED' && { retryAt }) });
    expect(error?.message, name).not.toContain('sensitive');
  }
});
