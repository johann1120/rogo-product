import { SITE_STATION_IDS, type SiteStationId, type SiteStatus, type SiteWorkflow } from '@/shared/core-api';

const labels: Record<SiteStationId, string> = {
  intake: 'Intake', queued: 'Queued', design: 'Design', design_review: 'Design review', plan: 'Plan',
  plan_review: 'Plan review', build: 'Build', final_review: 'Final review', done: 'Done',
};
export const stations = SITE_STATION_IDS.map(id => ({ id, name: labels[id] }));

export function status(station: SiteStationId | null, at: string): SiteStatus {
  const index = station ? SITE_STATION_IDS.indexOf(station) : -1;
  const label = station ? labels[station] : 'Not started';
  return {
    bucket: station === 'done' ? 'done' : station ? 'in_flight' : 'not_started',
    label, station, waitingOn: null, changedAt: at, sentence: label + '.',
    stations: stations.map(({ id }, i) => ({
      id, state: i < index ? 'done' : i === index ? 'current' : 'ahead',
    })),
    released: { state: 'not_released', at: null }, computedAt: at, upToDate: true,
  };
}

export function multipartStatus(at: string): SiteStatus {
  const waiting: SiteStatus = { ...status('queued', at), label: 'Waiting', waitingOn: 'delivery',
    sentence: 'The download needs the monthly totals first.' };
  return { ...waiting, parts: [
    { id: 'totals', title: 'Calculate monthly totals', waitsFor: [], ended: [], status: status('build', at) },
    { id: 'download', title: 'Download a statement', waitsFor: ['totals'], ended: [], status: waiting },
  ] };
}

export function workflow(shown: SiteStatus): SiteWorkflow {
  const { computedAt, released, upToDate } = shown;
  if (shown.parts) return {
    computedAt, upToDate,
    changes: shown.parts.flatMap(({ id: partId, title, waitsFor, ended, status }) =>
      workflow(status).changes.map(change => ({ ...change, partId, title, waitsFor, ended }))),
  };
  const design = {
    name: 'High-level design', outcome: 'done' as const,
    happened: 'The design was reviewed.', decided: 'The rate gets smaller on a narrow card. It is never shortened or wrapped.',
    next: 'Check the fit on a phone.', means: 'The full rate stays visible.', finishedAt: computedAt,
    rounds: 1, sideBySide: false,
  };
  const change = {
    status: shown, released, startedAt: computedAt,
    stations: shown.stations.map(item => ({
      ...item, name: labels[item.id], activities: item.id === 'design' && item.state === 'done' ? [design] : [],
    })),
  };
  return { computedAt, upToDate, changes: shown.station ? [change] : [] };
}
