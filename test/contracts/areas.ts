import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function areasContract({ connect, ids }: Fixture<'tree'>) {
  it('returns tree order with ancestor paths and the allowed levels', async () => {
    const { tree } = await connect('owner');
    expect(tree.canAddRoot).toBe(false);
    const root = tree.areas.find(item => item.id === ids.root)!;
    const child = tree.areas.find(item => item.id === ids.area)!;
    expect(root).toMatchObject({ ancestors: [], parentId: null, archived: false, canAdd: false });
    expect(child).toMatchObject({ ancestors: [ids.root], parentId: ids.root, archived: false, canAdd: true });
    expect(tree.areas.indexOf(root)).toBeLessThan(tree.areas.indexOf(child));
  });
}

export function areaWritesContract({ connect, op, ids }: Fixture) {
  async function setup() {
    const { tree, areaWrites } = await connect('owner');
    const parent = tree.areas.find(area => area.id === ids.area)!;
    const add = { kind: 'add', parentId: parent.id, name: 'Travel cards', version: parent.version, operationId: op() } as const;
    return { tree, areaWrites, add };
  }

  it('refuses a Viewer and an unknown parent', async () => {
    const { areaWrites, add } = await setup();
    await expect((await connect('viewer')).areaWrites.apply(add)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(areaWrites.apply({ ...add, parentId: ids.missing })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses creation on the closed levels advertised by the tree', async () => {
    const { tree, areaWrites, add } = await setup();
    const closed = { code: 'INVALID', reason: 'area_level_closed' };
    const root = tree.areas.find(item => item.id === ids.root)!;
    await expect(areaWrites.apply({ ...add, parentId: null, version: 0 })).rejects.toMatchObject(closed);
    await expect(areaWrites.apply({ ...add, parentId: root.id, version: root.version, operationId: op() })).rejects.toMatchObject(closed);
  });

  it('replays once, refuses a changed payload and fences stale edits', async () => {
    const { areaWrites, add } = await setup();
    const item = await areaWrites.apply(add);
    expect(await areaWrites.apply(add)).toEqual(item);
    expect((await connect('owner')).tree.areas.filter(area => area.name === add.name)).toHaveLength(1);
    await expect(areaWrites.apply({ ...add, name: 'Different' })).rejects.toMatchObject({ code: 'INVALID' });
    const rename = { kind: 'rename', id: item.id, operationId: op(), version: item.version, name: 'Holiday' } as const;
    const updated = await areaWrites.apply(rename);
    expect(updated.name).toBe('Holiday');
    expect(updated.version).toBeGreaterThan(item.version);
    expect(await areaWrites.apply(rename)).toEqual(updated);
    const stale = { code: 'INVALID', reason: 'stale_version' };
    await expect(areaWrites.apply({ ...rename, operationId: op() })).rejects.toMatchObject(stale);
    await expect(areaWrites.apply({ ...add, operationId: op(), parentId: item.id, version: item.version })).rejects.toMatchObject(stale);
  });

  it('moves and archives a new area, keeping its path valid', async () => {
    const { areaWrites, add } = await setup();
    const item = await areaWrites.apply(add);
    const moved = await areaWrites.apply({ kind: 'move', id: item.id, parentId: ids.destination,
      version: item.version, operationId: op() });
    expect(moved.ancestors).toEqual([ids.root, ids.destination]);
    await areaWrites.apply({ kind: 'archive', id: moved.id, version: moved.version, operationId: op() });
    const { tree } = await connect('owner');
    expect(tree.areas.find(area => area.id === item.id)).toMatchObject({ archived: true, canAdd: false });
  });
}
