import type { Part, Workflow } from '../ports/progress';

export type Asked = { name: string; date: string; text: string };

export function partStories(parts: Part[], flows: Workflow[]) {
  const titles = new Map(parts.map(part => [part.id, part.title]));
  const names = (ids: string[]) => ids.flatMap(id => titles.get(id) ?? []);
  return parts.map(part => ({
    ...part, waiting: names(part.waitsFor), stopped: names(part.ended),
    flows: flows.filter(flow => flow.partId === part.id),
  }));
}

export function story(workflow: Workflow, asked: Asked) {
  const { status } = workflow;
  const decisions = workflow.stations.flatMap(station => station.activities)
    .filter(activity => activity.finished && activity.decision)
    .sort((a, b) => b.finished!.localeCompare(a.finished!) || (b.order ?? 0) - (a.order ?? 0));
  return [
    { date: workflow.released ?? status.changed, label: status.label, text: status.summary },
    ...decisions.map(activity => ({
      date: activity.finished!, label: activity.name, text: activity.decision!,
    })),
    ...(workflow.started ? [{ date: workflow.started, label: 'Work started', text: '' }] : []),
    { date: asked.date, label: 'Asked by ' + asked.name, text: '“' + asked.text + '”' },
  ];
}
