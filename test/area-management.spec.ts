import type { AreaChange } from '@/domains/areas/core/ports/area-writes';
import { expect, it } from 'vitest';
import { createAreaState, managedAreas } from '@/domains/areas/infrastructure/sample';
import { operations } from '@/shared/primitives/operations';

it('sends one change per operation and shares state with a fresh adapter', async () => {
  const state = createAreaState();
  const once = operations(new Map(), 'p1', 'visuals');
  const changes: string[] = [];
  const connect = () => managedAreas(state, true, once, id => changes.push(id));
  const command = { kind: 'add', operationId: 'create', name: 'Travel', parentId: 'cards', version: 1 } as const;
  const child = await connect().writes.apply(command);
  await connect().writes.apply(command);
  await connect().writes.apply({ kind: 'rename', id: child.id, version: 1, operationId: 'rename', name: 'Holiday' });
  await connect().writes.apply({ kind: 'move', id: child.id, version: 2, operationId: 'move', parentId: 'detail' });
  expect((await connect().read.tree()).areas.find(item => item.id === child.id))
    .toMatchObject({ name: 'Holiday', ancestors: ['views', 'detail'], version: 3 });
  await connect().writes.apply({ kind: 'archive', id: child.id, version: 3, operationId: 'archive' });
  expect(changes).toEqual([child.id, child.id, child.id, child.id]);
});

function create(allowed: boolean, depth: number) {
  return managedAreas(createAreaState(undefined, depth), allowed, operations(new Map(), 'p1', 'visuals'), () => {});
}

const add = { kind: 'add', parentId: 'cards', name: 'Travel cards', version: 1, operationId: 'create' } as const;

it.each([1, 2])('enforces the same closed levels as the read at depth %i', async depth => {
  const { writes, read } = create(true, depth);
  const tree = await read.tree();
  expect(tree.canAddRoot).toBe(false);
  await expect(writes.apply({ ...add, parentId: null, version: 0 })).rejects.toMatchObject({ code: 'INVALID', reason: 'area_level_closed' });
  expect(tree.areas.find(item => item.id === 'views')?.canAdd).toBe(depth === 1);
  const action = writes.apply({ ...add, parentId: 'views', operationId: 'branch' });
  if (depth === 1) await expect(action).resolves.toMatchObject({ ancestors: ['views'] });
  else await expect(action).rejects.toMatchObject({ code: 'INVALID', reason: 'area_level_closed' });
});

it('allows a new root when the read grants it', async () => {
  const { writes, read } = create(true, 0);
  expect((await read.tree()).canAddRoot).toBe(true);
  await expect(writes.apply({ ...add, parentId: null, version: 0 })).resolves.toMatchObject({ ancestors: [] });
});

it('keeps every path valid through a move, a cycle attempt and archive', async () => {
  const { read, writes } = create(true, 2);
  const item = await writes.apply(add);
  const move = { kind: 'move', id: 'cards', parentId: 'motion', version: 1, operationId: 'move' } as const;
  await expect(writes.apply({ ...move, parentId: item.id })).rejects.toMatchObject({ code: 'INVALID' });
  await expect(writes.apply({ ...move, parentId: null })).rejects.toMatchObject({ code: 'INVALID' });
  const moved = await writes.apply(move);
  expect(moved).toMatchObject({ version: 2, ancestors: ['convo', 'motion'] });
  const reread = async () => (await read.tree()).areas.find(area => area.id === item.id);
  expect((await reread())?.ancestors).toEqual(['convo', 'motion', 'cards']);
  await writes.apply({ kind: 'archive', id: moved.id, version: 2, operationId: 'archive' });
  expect(await reread()).toMatchObject({ archived: true, canAdd: false });
  await expect(writes.apply({ ...add, parentId: item.id, operationId: 'nested' }))
    .rejects.toMatchObject({ code: 'NOT_FOUND' });
});

it('rejects malformed commands before changing anything', async () => {
  const { read, writes } = create(true, 2);
  const before = await read.tree();
  for (const value of [null, { ...add, version: 1.2 }, { ...add, kind: 'constructor' }, { ...add, name: ' ' },
    { ...add, parentId: 2 }, { ...add, operationId: '' }, { ...add, owner: true }]) {
    await expect(writes.apply(value as AreaChange)).rejects.toMatchObject({ code: 'INVALID' });
  }
  expect(await read.tree()).toEqual(before);
});
