import { SiteError } from '@/shared/primitives/errors';
import type { Activity, Progress, Status, Workflow } from '../core/ports/progress';
import { summarize } from '../core/services/station';
import { activities, histories, sampleNow, stations, type History } from './history';

function statusLabel(history: History, question?: string) {
  if (history.canceled) return 'Canceled';
  if (history.wait) return question ? 'Needs you' : 'Waiting for an answer';
  if (history.at === 'done') return history.released ? 'Released' : 'Done';
  return history.label ?? 'Not started';
}

function stationDetails(history: History, current: number, question?: string) {
  const steps = activities.map((step, index): Activity => {
    const { name } = step;
    if (history.skip?.includes(step.id)) {
      return { name, outcome: 'skipped', happened: 'Skipped for a small change.', meaning: 'No extra review is needed.' };
    }
    if (index > current) {
      return { name, outcome: 'ahead', happened: 'This has not started yet.', meaning: 'No action is needed yet.' };
    }
    const next = activities.slice(index + 1).find(item => !history.skip?.includes(item.id))?.name;
    if (index === current && history.at !== 'done') {
      return { name, outcome: 'current', happened: history.summary, next,
        meaning: question ?? 'The team is working on this. No action is needed from you.' };
    }
    return {
      name, outcome: 'done', happened: step.happened, next,
      decision: history.decisions?.[step.id] ?? step.decision,
      order: index,
      finished: step.station >= 6 ? history.completed ?? history.changed : history.started,
      meaning: step.id === 'done' && history.released ? 'You can use the change now.' : step.meaning,
    };
  });

  return stations.map((name, station) => summarize(name, steps.flatMap((activity, index) => {
    if (activities[index]?.station !== station) return [];
    if (activity.outcome !== 'current' || !history.parts) return [activity];
    const { parts } = history;
    const details = parts.map((part, partIndex) => ({
      ...part,
      order: index + (partIndex + 1) / (parts.length + 1),
      finished: part.outcome === 'sent back' ? history.changed : part.finished,
      next: part.outcome === 'sent back' ? 'Correct the issue and check again.' : parts[partIndex + 1]?.name ?? activity.next,
      decision: part.decision ?? (part.outcome === 'sent back' ? 'Correction requested.' : undefined),
    }));
    return [activity, ...details];
  })));
}

function describe(history: History, personId: string) {
  const question = history.wait?.personId === personId ? history.wait.question : undefined;
  const position = activities.findIndex(step => step.id === history.at);
  const details = history.started && !history.canceled ? stationDetails(history, position, question) : [];
  const current = details.find(station => station.state === 'current')?.name ?? null;
  const status: Status = {
    bucket: history.canceled ? 'done' : !history.started ? 'open' : current ? 'flight' : 'done',
    label: statusLabel(history, question),
    current, waitingOn: question ? 'you' : history.wait || history.part?.waitsFor.length ? 'delivery' : null, changed: history.changed, summary: history.summary,
    states: details.length ? details.map(station => station.state) : stations.map(() => 'ahead'),
    computedAt: history.computedAt ?? sampleNow,
    behind: history.behind ?? false, released: !!history.released,
  };
  const workflow: Workflow | undefined = history.started && details.length
    ? { ...(history.part && { partId: history.part.id }), started: history.started, released: history.released, status, stations: details }
    : undefined;
  return { status, workflow, position, part: history.part };
}

type Entry = History | History[];
type Source = Record<string, Entry> | ((id: string) => Entry | undefined);

export function sampleProgress(personId = 'p2', source: Source = histories): Progress & { status(id: string): Status } {
  function read(id: string) {
    const entry = typeof source === 'function' ? source(id) : Object.hasOwn(source, id) && source[id];
    if (!entry || (Array.isArray(entry) && !entry.length)) throw new SiteError('NOT_FOUND');
    return (Array.isArray(entry) ? entry : [entry]).map(history => describe(history, personId));
  }

  return {
    async stations() { return [...stations]; },
    async workflows(id) { return read(id).flatMap(item => item.workflow ?? []); },
    status(id) {
      const all = read(id);
      const { status } = all.reduce((a, b) => a.position < b.position ||
        (a.position === b.position && !a.status.released) ? a : b);
      const stale = all.map(item => item.status).filter(item => item.behind)
        .sort((a, b) => a.computedAt.localeCompare(b.computedAt))[0];
      const parts = all.flatMap(({ part, status }) => part ? [{ ...part, status, ended: [] }] : []);
      return {
        ...status, ...(parts.length > 1 && { parts }), released: all.every(item => item.status.released),
        behind: !!stale, computedAt: stale?.computedAt ?? status.computedAt,
      };
    },
  };
}

export function proposedHistory(parts: { title: string; waitsFor: string[] }[], changed: string): History[] {
  const ids = new Map(parts.map(({ title }, index) => [title, String(index + 1)]));
  return parts.map(({ title, waitsFor }, index) => ({
    changed, summary: waitsFor.length ? 'Waits for ' + waitsFor.join(', ') : 'Not started',
    label: waitsFor.length ? 'Waiting' : 'Not started',
    part: { id: String(index + 1), title, waitsFor: waitsFor.flatMap(name => ids.get(name) ?? []) },
  }));
}
