import { expect, it } from 'vitest';
import { apiPerson } from '@/platform/authentication/api';
import { createSiteApi, siteRoleSchema, siteSwitchesSchema } from '@/shared/core-api';

it('keeps product switches and drops legacy project details', async () => {
  const roles = siteRoleSchema.options;
  expect(roles).toEqual(['viewer', 'requester', 'product_owner']);
  const can = { canCreate: true, canAddNotes: false, canAddFiles: false, canTalkToAgent: true,
    canAnswerQuestions: false, canManageAreas: false, canOrderWork: false, canControlWork: true };
  expect(Object.keys(can).sort()).toEqual(siteSwitchesSchema.keyof().options.toSorted());
  const me = {
    person: { id: 'one', name: 'One' }, site: { name: 'Studio', link: '/' },
    otherSites: [{ name: 'Other', link: 'https://other.example' }],
    lastPlace: { productId: 'product', projectId: 'project' },
    places: [{ productId: 'product', name: 'Product', role: null, can,
      projects: roles.map(role => ({ projectId: role, name: role, role, can })) }],
  };
  const client = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}),
    fetch: async () => Response.json({ data: me }) });
  expect(await apiPerson(client.call).current()).toEqual({
    ...me, lastPlace: { productId: 'product' },
    places: [{ productId: 'product', name: 'Product', role: null, can }],
  });
  const older = Object.fromEntries(Object.entries(can).filter(([key]) => key !== 'canControlWork'));
  const before = { ...me, places: [{ ...me.places[0]!, can: older }] };
  const olderClient = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}),
    fetch: async () => Response.json({ data: before }) });
  expect((await apiPerson(olderClient.call).current()).places[0]!.can.canControlWork).toBe(false);
});

it('sends only the two place ids when remembering a resolved place', async () => {
  const current = { productId: 'product', projectId: null, key: 'product', can: { canCreate: true } };
  const writes: unknown[] = [];
  const client = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
    writes.push([String(url), init?.method, JSON.parse(String(init?.body))]);
    return new Response(null, { status: 204 });
  } });
  await apiPerson(client.call).remember(current);
  expect(writes).toEqual([['https://core.test/site/v1/me/last-place', 'PUT', { productId: 'product', projectId: null }]]);
});
