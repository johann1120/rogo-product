import type {
  SiteActivity, SiteApi, SiteStatus, SiteWorkflow, SiteWorkflowStation,
} from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Activity, Progress, Station, Status, Workflow } from '../../core/ports/progress';

type Place = { productId: string };

const buckets: Record<SiteStatus['bucket'], Status['bucket']> = {
  not_started: 'open', in_flight: 'flight', done: 'done',
};
const outcomes: Record<SiteActivity['outcome'], Activity['outcome']> = {
  running: 'current', done: 'done', skipped: 'skipped', failed: 'sent back',
};

export function mapStatus(value: SiteStatus, stationName?: string): Status {
  const { station } = value;
  return {
    ...(value.parts && { parts: value.parts.map(({ status, ...part }) => ({ ...part, status: mapStatus(status) })) }),
    bucket: buckets[value.bucket], label: value.label,
    current: stationName ?? (station ? station[0]!.toUpperCase() + station.slice(1).replaceAll('_', ' ') : null),
    waitingOn: value.waitingOn, changed: value.changedAt, summary: value.sentence,
    states: value.stations.map(item => item.state), released: value.released.state === 'released',
    computedAt: value.computedAt, behind: !value.upToDate,
    ...(value.held && { held: true }), ...(value.start && { start: value.start }),
  };
}

function activity(value: SiteActivity, order: number): Activity {
  const outcome = value.sideBySide ? 'side by side' : value.rounds > 1 ? 'sent back' : outcomes[value.outcome];
  return {
    name: value.name, outcome, happened: value.happened, decision: value.decided || undefined,
    next: value.next || undefined, meaning: value.means, finished: value.finishedAt ?? undefined, order,
  };
}

function station(value: SiteWorkflowStation, offset: number): Station {
  const complete = value.activities.some(item => item.outcome === 'done');
  return {
    name: value.name, state: value.state === 'ahead' && complete ? 'partly done' : value.state,
    summary: value.summary ?? '', activities: value.activities.map((item, index) => activity(item, offset + index)),
  };
}

function workflows(data: SiteWorkflow): Workflow[] {
  const result: Workflow[] = [];
  for (const { status, stations, startedAt, released, partId } of data.changes) {
    if (!status) continue;
    const current = stations.find(item => item.id === status.station);
    const mapped = mapStatus(status, current?.name);
    let offset = 0;
    const details = stations.map(item => {
      const step = station(item, offset);
      offset += item.activities.length;
      return step;
    });
    result.push({
      ...(partId && { partId }),
      started: startedAt ?? null,
      released: released.state === 'released' ? released.at ?? undefined : undefined,
      stations: details,
      status: { ...mapped, states: details.map(item => item.state), behind: mapped.behind || !data.upToDate },
    });
  }
  if (data.changes.length && !result.length) throw new SiteError('UNAVAILABLE', 'Core returned a workflow without status.');
  return result;
}

export function apiProgress(call: SiteApi['call'], { productId }: Place): Progress {
  const query = {};
  return {
    async stations() {
      const { data } = await call('progressStations', { params: { productId }, query });
      return data.stations.map(item => item.name);
    },
    async workflows(id) {
      const { data } = await call('requestWorkflow', { params: { productId, id }, query });
      return workflows(data);
    },
  };
}
