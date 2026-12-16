import type { Area } from '../../../areas/core/ports/areas';
import type { Bucket } from '../../../progress/core/ports/progress';
import type { Row } from '../ports/work';
import { areaPath, matchingAreas } from './areas';

export function compareRows(a: Row, b: Row) {
  return Number(b.status.waitingOn === 'you') - Number(a.status.waitingOn === 'you')
    || (b.status.changed ?? '').localeCompare(a.status.changed ?? '') || a.id.localeCompare(b.id);
}

export function filterWork(rows: Row[], areas: Area[], chosen: string[], mine = false) {
  return rows.filter(row => (!mine || row.creator?.me) && matchingAreas(row, areas, chosen).length);
}

export type Scope = Bucket | 'all';

export function counts(rows: Row[]) {
  const totals = { flight: 0, open: 0, done: 0, all: rows.length };
  for (const row of rows) totals[row.status.bucket]++;
  return totals;
}

export function search(rows: Row[], areas: Area[], scope: Scope, query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return rows.filter(row => {
    if (scope !== 'all' && row.status.bucket !== scope) return false;
    const text = [row.number, row.title, row.text, row.status.summary, row.creator?.name,
      ...row.areas.flatMap(id => areaPath(areas, id))].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}
