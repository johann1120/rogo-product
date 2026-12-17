import type { Area } from '../../../areas/core/ports/areas';
import type { Bucket } from '../../../progress/core/ports/progress';
import type { ListSettings } from '../ports/settings';
import type { ProjectAreas, Row } from '../ports/work';
import { areaPath, matchingAreas } from './areas';
import { projectTerms } from './projects';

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

export function search(rows: Row[], areas: Area[], scope: Scope, query: string, projects: ProjectAreas[] = []) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return rows.filter(row => {
    if (scope !== 'all' && row.status.bucket !== scope) return false;
    const text = [row.number, row.title, row.text, row.status.summary, row.creator?.name,
      ...row.areas.flatMap(id => areaPath(areas, id)), ...projectTerms(row, projects)].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function rowArea(row: Row, areas: Area[], picked: string | null) {
  const within = areas.find(area => area.id === picked);
  const depth = within ? within.ancestors.length + 1 : 0;
  return matchingAreas(row, areas, within ? [within.id] : [])
    .map(area => areaPath(areas, area.id).slice(depth).join(' / ') || within!.name).join(', ');
}

export function rowShows(settings: ListSettings) {
  return { title: true, area: true, status: true, updated: settings.view === 'Label' };
}
