import { expect, it } from 'vitest';
import { story } from '@/domains/progress/core/services/story';
import { histories, twoWorkflows } from '@/domains/progress/infrastructure/history';
import { sampleProgress } from '@/domains/progress/infrastructure/sample';

it('summarizes the least advanced workflow while preserving order and each story', async () => {
  const progress = sampleProgress('reader', { languages: twoWorkflows });
  const flows = await progress.workflows('languages');
  expect(flows.map(flow => flow.status.current)).toEqual(['Build', 'Design']);
  expect(progress.status('languages')).toMatchObject({
    current: 'Design', behind: true, computedAt: '2026-12-14T10:15:00Z', released: false,
  });
  const asked = { name: 'Reader', date: '2026-12-01', text: 'Choose a language' };
  expect(flows.map(flow => story(flow, asked)[0])).toEqual(twoWorkflows.map(history => ({
    date: history.changed, label: history.label, text: history.summary,
  })));
});

it('keeps the stale time visible even if another workflow is less advanced', () => {
  const progress = sampleProgress('reader', { multi: [twoWorkflows[1]!, histories['RQ-133']!] });
  expect(progress.status('multi')).toMatchObject({
    current: 'Intake', behind: true, computedAt: twoWorkflows[1]!.computedAt,
  });
});

it('only reports release once all changes have been released', async () => {
  const first = histories['RQ-112']!;
  const second = histories['RQ-119']!;
  const changes = [first, second];
  const progress = sampleProgress('reader', () => changes);
  expect(progress.status('multi')).toMatchObject({ bucket: 'done', label: 'Done', released: false });
  expect((await progress.workflows('multi')).map(flow => flow.status.released)).toEqual([true, false]);
  changes[1] = { ...second, released: '2026-12-15' };
  expect(progress.status('multi')).toMatchObject({ label: 'Released', released: true });
});

it('distinguishes unstarted requests from missing ones', async () => {
  const progress = sampleProgress();
  expect(progress.status('RQ-155').bucket).toBe('open');
  expect(await progress.workflows('RQ-155')).toEqual([]);
  await expect(progress.workflows('constructor')).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
