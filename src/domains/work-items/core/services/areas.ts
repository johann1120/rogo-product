import type { Area } from '../../../areas/core/ports/areas';
import type { RequestItem } from '../ports/work';

export const unassigned: Area = { id: 'none', name: 'No area yet', ancestors: [], parentId: null, version: 0, order: 0, archived: false, canAdd: false };

export function activeSelection(chosen: string[], areas: Pick<Area, 'id'>[]) {
  const valid = new Set([...areas, unassigned].map(area => area.id));
  return [...new Set(chosen.filter(id => valid.has(id)))];
}

export function areaPath(areas: Area[], id: string) {
  const path = areas.find(area => area.id === id)?.ancestors ?? [];
  return [...path, id].map(key => areas.find(area => area.id === key)?.name ?? unassigned.name);
}

export function selection(area: Area, areas: Area[], chosen: string[]) {
  if (chosen.includes(area.id) || area.ancestors.some(id => chosen.includes(id))) return 'checked';
  return areas.some(other => other.ancestors.includes(area.id) && chosen.includes(other.id))
    ? 'mixed' : 'clear';
}

export function toggleArea(area: Area, areas: Area[], chosen: string[]) {
  const next = new Set(chosen);
  const branch = [...area.ancestors, area.id];
  const selectedAt = branch.findIndex(id => next.has(id));
  for (const child of areas) {
    if (child.ancestors.includes(area.id)) next.delete(child.id);
  }
  if (selectedAt < 0) {
    next.add(area.id);
    for (const parent of [...area.ancestors].reverse()) {
      const siblings = areas.filter(other => other.ancestors.at(-1) === parent);
      if (siblings.length < 2 || !siblings.every(child => next.has(child.id))) break;
      for (const child of siblings) next.delete(child.id);
      next.add(parent);
    }
  } else {
    next.delete(branch[selectedAt]!);
    const split = branch.slice(selectedAt, -1);
    for (const sibling of areas) {
      const parent = sibling.ancestors.at(-1);
      if (parent && split.includes(parent) && !branch.includes(sibling.id)) {
        next.add(sibling.id);
      }
    }
  }
  return [...next];
}

export function matchingAreas(item: Pick<RequestItem, 'areas'>, areas: Area[], chosen: string[]) {
  const assigned = item.areas.length ? areas.filter(area => item.areas.includes(area.id)) : [unassigned];
  return chosen.length ? assigned.filter(area => selection(area, areas, chosen) === 'checked') : assigned;
}
