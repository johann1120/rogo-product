import { expect, it } from 'vitest';
import { createSiteApi, workListSettingsSchema, WORK_LIST_DEFAULTS } from '@/shared/core-api';
import { apiSettings } from '@/domains/work-items/infrastructure/api/settings';
import { defaults } from '@/domains/work-items/core/ports/settings';

const place = { productId: 'product', projectId: 'project' };
const areas = [{ id: 'kept' }];

it('maps all five groupings, both views and both scopes, with one legacy grouping', async () => {
  const { groupBy, grouping, status, owner } = workListSettingsSchema.shape;
  const names = { area: 'Area', status: 'Status', kind: 'Kind', askedBy: 'Asked by', none: 'Nothing' } as const;
  const views = { label: 'Label', line: 'Line' } as const;
  const who = { mine: 'Mine', everyone: 'Everyone' } as const;
  expect(Object.keys(names)).toEqual(grouping.unwrap().options);
  expect(Object.keys(views)).toEqual(status.options);
  expect(Object.keys(who)).toEqual(owner.options);
  expect(groupBy.options).toEqual(['area', 'none']);
  for (const mode of grouping.unwrap().options) {
    for (const view of status.options) {
      for (const person of owner.options) {
        const data = { areaIds: ['kept', 'removed', 'none'], grouping: mode, groupBy: 'none', status: view, owner: person };
        const writes: unknown[] = [];
        const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
          if (init?.method === 'PUT') writes.push([String(url), JSON.parse(String(init.body))]);
          return Response.json({ data });
        } });
        const settings = apiSettings(call, place, areas);
        const saved = await settings.read();
        expect(saved).toEqual({ areas: ['kept', 'none'], grouping: names[mode], view: views[view], who: who[person] });
        await settings.save({ ...saved, areas: data.areaIds });
        expect(writes).toEqual([['https://core.test/site/v1/products/product/me/settings/work-list?project=project',
          { ...data, areaIds: ['kept', 'none'], groupBy: mode === 'area' ? 'area' : 'none' }]]);
      }
    }
  }
});

it('reads older preferences and rejects invalid presentation settings before saving', async () => {
  const calls: string[] = [];
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async url => {
    calls.push(String(url));
    return Response.json({ data: { ...WORK_LIST_DEFAULTS, groupBy: 'none' } });
  } });
  const settings = apiSettings(call, { ...place, projectId: null }, areas);
  expect(await settings.read()).toEqual({ ...defaults, grouping: 'Nothing' });
  await expect(settings.save({ ...defaults, view: 'Other' as 'Label' })).rejects.toMatchObject({ code: 'INVALID' });
  expect(calls).toEqual(['https://core.test/site/v1/products/product/me/settings/work-list']);
});
