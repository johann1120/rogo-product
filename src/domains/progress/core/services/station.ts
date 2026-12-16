import type { Activity, Station } from '../ports/progress';

export function summarize(name: string, activities: Activity[]): Station {
  const active = activities.find(a => a.outcome === 'current' || (a.outcome === 'side by side' && !a.finished));
  const complete = activities.filter(a => a.outcome === 'done' || a.finished);
  const remaining = activities.some(a => a.outcome === 'ahead');
  const state = active ? 'current' : complete.length ? (remaining ? 'partly done' : 'done')
    : remaining ? 'ahead' : 'skipped';
  const summary = active?.happened ?? complete.at(-1)?.decision ?? '';
  return { name, activities, state, summary };
}
