import type { Area, Tree } from '../ports/areas';

export type OutlineRow = { area: Area; depth: number; path: string; leaf: boolean };

export function outline(tree: Tree): OutlineRow[] {
  const active = tree.areas.filter(area => !area.archived);
  const names = new Map(active.map(area => [area.id, area.name]));
  const children = new Map<string | null, Area[]>();
  for (const area of active) children.set(area.parentId, [...children.get(area.parentId) ?? [], area]);
  const rows: OutlineRow[] = [];
  function visit(parent: string | null, depth: number) {
    for (const area of [...children.get(parent) ?? []].sort((a, b) => a.order - b.order)) {
      const path = [...area.ancestors, area.id].map(id => names.get(id) ?? '').join(' / ');
      rows.push({ area, depth, path, leaf: !children.has(area.id) });
      visit(area.id, depth + 1);
    }
  }
  visit(null, 0);
  return rows;
}

export function findAreas(rows: OutlineRow[], query: string) {
  const text = query.trim().toLowerCase();
  return text ? rows.filter(row => row.path.toLowerCase().includes(text)) : rows;
}
