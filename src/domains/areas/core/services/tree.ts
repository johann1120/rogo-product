import { SiteError } from '@/shared/primitives/errors';
import type { Area, Tree } from '../ports/areas';

type Item = Pick<Area, 'id' | 'name' | 'version' | 'parentId' | 'archived'>;
export type AreaState = { items: Item[]; depth: number };

export function ancestorPaths(items: readonly Pick<Area, 'id' | 'parentId'>[]) {
  const children = new Map<string | null, string[]>();
  for (const { id, parentId } of items) {
    const siblings = children.get(parentId) ?? [];
    siblings.push(id);
    children.set(parentId, siblings);
  }
  const paths = new Map<string, string[]>();
  function visit(parent: string | null, path: string[]) {
    for (const id of children.get(parent) ?? []) {
      if (paths.has(id)) throw new SiteError('UNAVAILABLE');
      paths.set(id, path);
      visit(id, [...path, id]);
    }
  }
  visit(null, []);
  if (paths.size !== items.length) throw new SiteError('UNAVAILABLE');
  return paths;
}

export function areaTree({ items, depth }: AreaState): Tree {
  const lookup = new Map(items.map(item => [item.id, item]));
  const orderByParent = new Map<string | null, number>();
  const areas = Array.from(ancestorPaths(items), ([id, ancestors]) => {
    const item = lookup.get(id)!;
    const order = orderByParent.get(item.parentId) ?? 0;
    orderByParent.set(item.parentId, order + 1);
    const archived = item.archived || ancestors.some(parent => lookup.get(parent)!.archived);
    const canAdd = !archived && ancestors.length + 1 >= depth;
    return { ...item, order, archived, canAdd, ancestors };
  });
  return { areas, canAddRoot: depth === 0 };
}

export function activeAreas(tree: Tree) {
  return tree.areas.filter(area => !area.archived);
}
