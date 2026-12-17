import { expect } from 'vitest';
import type { Fixture } from './fixture';

export async function deliverySequence({ connect, ids }: Fixture<'work' | 'progress'>,
  cases: { parallel: string; correction: string; missing: string; missingProduct?: string; done: string }) {
  for (const role of ['viewer', 'requester', 'owner'] as const) {
    const { work, progress } = await connect(role);
    const question = (await work.request(ids.waiting)).status;
    expect(question.waitingOn, role).toBe(role === 'viewer' ? 'delivery' : 'you');
    const activities = async (id: string) => (await progress.workflows(id))
      .flatMap(flow => flow.stations).flatMap(station => station.activities);
    const together = (await activities(cases.parallel)).filter(activity => activity.outcome === 'side by side');
    expect(together, role).toHaveLength(2);
    const history = await activities(cases.correction);
    const failed = history.findIndex(activity => activity.outcome === 'sent back');
    expect(failed, role).toBeGreaterThanOrEqual(0);
    expect(history.slice(failed + 1).some(activity => activity.outcome === 'done'), role).toBe(true);
    const source = cases.missingProduct ? (await connect(role, cases.missingProduct)).progress : progress;
    expect((await source.workflows(cases.missing)).some(flow => flow.status.behind), role).toBe(true);
    expect((await work.request(cases.done)).status, role).toMatchObject({ bucket: 'done', released: false });
  }
}
