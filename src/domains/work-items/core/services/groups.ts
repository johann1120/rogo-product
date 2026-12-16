import type { Area } from '../../../areas/core/ports/areas';
import type { Row } from '../ports/work';
import { areaPath, matchingAreas, unassigned } from './areas';
import { compareRows } from './list';

type Section = { id: string; name: string; rows: Row[] };
type Group = { id: string; name: string; sections: Section[] };

function byArea(rows: Row[], areas: Area[], chosen: string[]): Group[] {
  const sections = new Map<string, Row[]>();
  for (const row of rows) {
    for (const area of matchingAreas(row, areas, chosen)) {
      if (!sections.has(area.id)) sections.set(area.id, []);
      sections.get(area.id)!.push(row);
    }
  }
  const tree = [...areas, unassigned];
  return tree.filter(area => !area.ancestors.length).map(root => ({
    id: root.id, name: root.name,
    sections: tree.filter(area => (area.ancestors[0] ?? area.id) === root.id && sections.has(area.id))
      .map(area => ({
        id: area.id, name: areaPath(areas, area.id).slice(1).join(' / '), rows: sections.get(area.id)!,
      })),
  })).filter(group => group.sections.length);
}

function together(name: string, rows: Row[]): Group {
  return { id: name, name, sections: [{ id: name, name: '', rows }] };
}

function by(key: (row: Row) => string) {
  return (rows: Row[]) => {
    const buckets = Map.groupBy(rows, key);
    return [...buckets.keys()].sort().map(name => together(name, buckets.get(name)!));
  };
}

export const groupings = {
  Area: byArea,
  Status: by(row => row.status.label),
  Kind: by(row => row.kind),
  'Asked by': by(row => row.creator?.name ?? 'Unknown'),
  Nothing: (rows: Row[]) => [together('', rows)],
};

export type Grouping = keyof typeof groupings;

export function groupRows(mode: Grouping, rows: Row[], areas: Area[], chosen: string[]) {
  return groupings[mode]([...rows].sort(compareRows), areas, chosen).map(group => ({
    ...group,
    count: new Set(group.sections.flatMap(section => section.rows.map(row => row.id))).size,
  }));
}
