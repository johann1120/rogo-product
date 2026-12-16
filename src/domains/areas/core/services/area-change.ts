import { SiteError } from '@/shared/primitives/errors';
import type { AreaChange } from '../ports/area-writes';
import type { Area, Tree } from '../ports/areas';

export const maxAreaName = 120;

function text(input: unknown, limit: number) {
  return typeof input === 'string' && input.length <= limit && !!input.trim();
}

const fields = {
  add: ['parentId', 'name'],
  rename: ['id', 'name'],
  move: ['id', 'parentId'],
  archive: ['id'],
} as const;

export function validChange(input: unknown): asserts input is AreaChange {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new SiteError('INVALID');
  const value = input as Record<string, unknown>;
  if (typeof value.kind !== 'string' || !Object.hasOwn(fields, value.kind)
    || !text(value.operationId, 200) || !Number.isSafeInteger(value.version) || Number(value.version) < 0) {
    throw new SiteError('INVALID');
  }
  const expected = fields[value.kind as keyof typeof fields];
  if (Object.keys(value).length !== expected.length + 3) throw new SiteError('INVALID');
  for (const key of expected) {
    if (key === 'parentId' && value[key] === null) continue;
    if (!text(value[key], key === 'name' ? maxAreaName : 200)) throw new SiteError('INVALID');
  }
}

function active(tree: Tree, id: string) {
  const area = tree.areas.find(item => item.id === id && !item.archived);
  if (!area) throw new SiteError('NOT_FOUND');
  return area;
}

export function canMoveTo(area: Area, parent: Area | null, tree: Tree) {
  return parent === null
    ? tree.canAddRoot && area.parentId !== null
    : parent.canAdd && parent.id !== area.parentId && parent.id !== area.id && !parent.ancestors.includes(area.id);
}

export function checkChange(tree: Tree, change: AreaChange) {
  const id = change.kind === 'add' ? change.parentId : change.id;
  const area = id === null ? null : active(tree, id);
  if (change.version !== (area?.version ?? 0)) throw new SiteError('INVALID', undefined, undefined, 'stale_version');
  if (change.kind === 'add' && !(area?.canAdd ?? tree.canAddRoot)) throw new SiteError('INVALID', undefined, undefined, 'area_level_closed');
  if (change.kind === 'move') {
    const destination = change.parentId === null ? null : active(tree, change.parentId);
    if (!area || !canMoveTo(area, destination, tree)) throw new SiteError('INVALID');
  }
}
