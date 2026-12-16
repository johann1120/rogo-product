import { expect, it } from 'vitest';
import { fakeCore } from './core/fake-core';
import { apiAreas, apiAreaWrites } from '@/domains/areas/infrastructure/api/areas';
import { createSiteApi } from '@/shared/core-api';

const root = { id: 'top', name: 'Top', version: 5, order: 9, parentId: null, archived: true, canAdd: false };
const branch = { ...root, id: 'branch', name: 'Branch', parentId: root.id, order: 2, archived: false, canAdd: true };
const leaf = { ...branch, id: 'leaf', name: 'Leaf', parentId: branch.id, order: 7, canAdd: false };

it('preserves server order, archive flags and add permissions while deriving paths from parent ids', async () => {
  const calls: string[] = [];
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async url => {
    calls.push(String(url));
    return Response.json({ data: [root, leaf, branch], canAddRoot: true });
  } });
  expect(await apiAreas(call, { productId: 'x', projectId: 'y' }).tree()).toEqual({
    canAddRoot: true, areas: [
      { ...root, ancestors: [] }, { ...leaf, ancestors: ['top', 'branch'] }, { ...branch, ancestors: ['top'] },
    ],
  });
  expect(calls).toEqual(['https://core.test/site/v1/products/x/areas?project=y']);
});

it('keeps creation closed when no permission is supplied', async () => {
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}),
    fetch: async () => Response.json({ data: [{ ...root, canAdd: undefined, archived: false }] }) });
  expect(await apiAreas(call, { productId: 'x', projectId: null }).tree())
    .toMatchObject({ canAddRoot: false, areas: [{ canAdd: false }] });
});

it('sends a parent version for a child and the edited area version for each later change', async () => {
  const { fetch, token, ids } = fakeCore();
  const mutations: unknown[] = [];
  const { call } = createSiteApi({
    baseUrl: 'https://core.test', headers: () => ({ 'cf-access-jwt-assertion': token('owner') }),
    fetch: async (input, init) => {
      if (init?.method !== 'GET') mutations.push([init?.method, String(input), JSON.parse(String(init?.body))]);
      return fetch(input, init);
    },
  });
  const { apply } = apiAreaWrites(call, { productId: ids.product, projectId: ids.project });
  const added = await apply({ kind: 'add', operationId: 'adding-1', name: 'Travel', parentId: ids.area, version: 1 });
  const id = added.id;
  expect(added).toMatchObject({ ancestors: [ids.root, ids.area], canAdd: true });
  await apply({ kind: 'rename', operationId: 'rename-2', id, name: 'Holiday', version: 1 });
  const moved = await apply({ kind: 'move', operationId: 'moving-3', id, parentId: ids.destination, version: 2 });
  expect(moved).toMatchObject({ ancestors: [ids.root, ids.destination], name: 'Holiday' });
  const archived = await apply({ kind: 'archive', operationId: 'archive4', id, version: 3 });
  expect(archived).toMatchObject({ archived: true, canAdd: false, version: 4 });
  const path = 'https://core.test/site/v1/products/' + ids.product + '/areas';
  const query = '?project=' + ids.project;
  expect(mutations).toEqual([
    ['POST', path + query, { opId: 'adding-1', name: 'Travel', parentId: ids.area, parentVersion: 1 }],
    ['PATCH', path + '/' + id + query, { opId: 'rename-2', version: 1, name: 'Holiday' }],
    ['PUT', path + '/' + id + '/parent' + query, { opId: 'moving-3', version: 2, parentId: ids.destination }],
    ['PUT', path + '/' + id + '/archive' + query, { opId: 'archive4', version: 3, archived: true }],
  ]);
});

it('omits the parent version at the root and uses Core’s returned permissions', async () => {
  const sent: unknown[] = [];
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (_, init) => {
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ data: { ...root, archived: false, canAdd: true } });
  } });
  const { apply } = apiAreaWrites(call, { productId: 'product', projectId: null });
  const area = await apply({ kind: 'add', parentId: null, name: root.name, version: 0, operationId: 'add-root' });
  expect(area).toMatchObject({ ancestors: [], canAdd: true });
  expect(sent).toEqual([{ parentId: null, opId: 'add-root', name: root.name }]);
});

it('respects current grants and returns Core’s refusal reason for a closed level', async () => {
  const { fetch, ids, token } = fakeCore();
  const place = { productId: ids.product, projectId: null };
  const add = { kind: 'add', parentId: ids.root, version: 1, name: 'New', operationId: 'new-area' } as const;
  for (const role of ['viewer', 'requester', 'owner'] as const) {
    const { call } = createSiteApi({ baseUrl: 'https://core.test', fetch,
      headers: () => ({ 'cf-access-jwt-assertion': token(role) }) });
    const expected = role === 'owner' ? { code: 'INVALID', reason: 'area_level_closed' } : { code: 'NOT_ALLOWED' };
    await expect(apiAreaWrites(call, place).apply(add)).rejects.toMatchObject(expected);
  }
});
