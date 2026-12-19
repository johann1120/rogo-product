import { expect, it } from 'vitest';
import { createSiteApi, workListSettingsSchema, WORK_LIST_DEFAULTS } from '@/shared/core-api';
import { apiLayout, apiSettings } from '@/domains/work-items/infrastructure/api/settings';
import { defaults } from '@/domains/work-items/core/ports/settings';

const place = { productId: 'product' };
const areas = [{ id: 'kept' }];

it('maps both views and both scopes, ignores a stored grouping and writes no grouping', async () => {
  const { groupBy, status, owner } = workListSettingsSchema.shape;
  const views = { label: 'Label', line: 'Line' } as const;
  const who = { mine: 'Mine', everyone: 'Everyone' } as const;
  expect(Object.keys(views)).toEqual(status.options);
  expect(Object.keys(who)).toEqual(owner.options);
  expect(groupBy.options).toEqual(['area', 'none']);
  for (const grouping of ['kind', undefined] as const) {
    for (const view of status.options) {
      for (const person of owner.options) {
        const data = { areaIds: ['kept', 'removed', 'none'], grouping, groupBy: 'area', status: view, owner: person };
        const writes: unknown[] = [];
        const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
          if (init?.method === 'PUT') writes.push([String(url), JSON.parse(String(init.body))]);
          return Response.json({ data });
        } });
        const settings = apiSettings(call, place, areas);
        const saved = await settings.read();
        expect(saved).toEqual({ areas: ['kept', 'none'], view: views[view], who: who[person], density: 'Comfortable', show: [] });
        await settings.save({ ...saved, areas: data.areaIds });
        expect(writes).toEqual([['https://core.test/site/v1/products/product/me/settings/work-list',
          { areaIds: ['kept', 'none'], groupBy: 'none', status: view, owner: person, density: 'comfortable', show: [] }]]);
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
  const settings = apiSettings(call, { ...place }, areas);
  expect(await settings.read()).toEqual(defaults);
  await expect(settings.save({ ...defaults, view: 'Other' as 'Label' })).rejects.toMatchObject({ code: 'INVALID' });
  expect(calls).toEqual(['https://core.test/site/v1/products/product/me/settings/work-list']);
});

it('maps both densities and the conversation layout both ways', async () => {
  const { density } = workListSettingsSchema.shape;
  expect(density.unwrap().options).toEqual(['comfortable', 'condensed']);
  const writes: unknown[] = [];
  const layout = { placement: 'full', panels: { nav: { open: false, width: 200 }, dock: { open: true, width: 480 } } };
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
    if (init?.method === 'PUT') writes.push([String(url), JSON.parse(String(init.body))]);
    if (String(url).endsWith('/conversation')) return Response.json({ data: layout });
    return Response.json({ data: { ...WORK_LIST_DEFAULTS, density: 'condensed' } });
  } });
  expect((await apiSettings(call, place, areas).read()).density).toBe('Condensed');
  const port = apiLayout(call);
  const read = await port.read();
  expect(read).toEqual({ ...layout, placement: 'Full' });
  await port.save({ ...read, placement: 'Bar' });
  await expect(port.save({ ...read, placement: 'Window' as 'Bar' })).rejects.toMatchObject({ code: 'INVALID' });
  expect(writes).toEqual([['https://core.test/site/v1/me/settings/conversation', { ...layout, placement: 'bar' }]]);
});

it('maps the statuses shown both ways and reads none stored as every status', async () => {
  const writes: unknown[] = [];
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
    if (init?.method === 'PUT') writes.push(JSON.parse(String(init.body)).show);
    return Response.json({ data: { ...WORK_LIST_DEFAULTS, show: ['in_flight', 'not_started'] } });
  } });
  const settings = apiSettings(call, place, areas);
  expect((await settings.read()).show).toEqual(['flight', 'open']);
  await settings.save({ ...defaults, show: ['done', 'flight'] });
  await settings.save({ ...defaults, show: ['done', 'flight', 'open'] });
  await expect(settings.save({ ...defaults, show: ['waiting' as 'done'] })).rejects.toMatchObject({ code: 'INVALID' });
  expect(writes).toEqual([['in_flight', 'done'], []]);
});

it('maps the answer length both ways', async () => {
  const writes: unknown[] = [];
  const layout = { placement: 'panels', panels: { nav: { open: true, width: 260 }, dock: { open: true, width: 400 } }, replyLength: 'short' };
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
    if (init?.method === 'PUT') writes.push(JSON.parse(String(init.body)));
    return Response.json({ data: layout });
  } });
  const port = apiLayout(call);
  const read = await port.read();
  expect(read.reply).toBe('Short');
  await port.save({ ...read, reply: 'Detailed' });
  expect(writes).toEqual([{ ...layout, replyLength: 'detailed' }]);
});
