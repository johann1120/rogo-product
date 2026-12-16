import { expect, it } from 'vitest';
import { sampleAreas } from '../src/domains/areas/infrastructure/sample';
import { sampleProgress } from '../src/domains/progress/infrastructure/sample';
import { resolvePlace } from '@/app/resolve';
import { requests } from '@/domains/work-items/infrastructure/requests';
import { sampleNow } from '@/domains/progress/infrastructure/history';
import { fromSeed, sampleWork } from '../src/domains/work-items/infrastructure/sample';
import { counts } from '../src/domains/work-items/core/services/list';

const { work, progress } = await resolvePlace();

const waiting = {
  id: 'other', creator: { id: 'someone-else', name: 'Other', me: false },
  person: 'reader', question: 'Which fee?',
};

function factory(person: string) {
  const progress = sampleProgress(person, {
    [waiting.id]: { started: '2026-11-05', changed: '2026-11-06', at: 'intake', label: 'Needs you',
      summary: 'Fee amount', wait: { personId: waiting.person, question: waiting.question } },
  });
  const item = fromSeed({ ...requests[0]!, id: waiting.id, creator: waiting.creator }, 'studio');
  return { progress, work: sampleWork(person, () => [item], progress.status, sampleNow) };
}

it('reads an idea without a number and a past request without a known creator', async () => {
  expect((await work.request('RQ-152')).number).toBeNull();
  expect((await work.request('archived')).creator).toBeNull();
  await expect(work.list('bad')).rejects.toMatchObject({ code: 'INVALID' });
});

it('covers the full sample including open ideas and unreleased work', async () => {
  const { rows } = await work.list();
  expect(counts(rows)).toEqual({ flight: 12, open: 9, done: 15, all: 36 });
  expect(rows.filter(row => row.kind === 'Idea').every(row => row.status.bucket === 'open')).toBe(true);
  expect((await work.request('RQ-119')).status.label).toBe('Done');
  expect(await progress.workflows('RQ-155')).toEqual([]);
  expect((await work.request('RQ-141')).status.states).toContain('partly done');
  expect((await sampleAreas().tree()).areas).toHaveLength(18);
});

it('keeps a skipped station separate from a finished one and defaults to Done without release evidence', async () => {
  const source = sampleProgress('reader', {
    skipped: { started: '2026-11-01', changed: '2026-11-02', summary: 'Finished.', at: 'done', skip: ['hldr', 'ddr'] },
  });
  const skipped = source.status('skipped');
  expect(skipped?.states[3]).toBe('skipped');
  expect(skipped?.label).toBe('Done');
  expect(skipped?.bucket).toBe('done');
});

it('limits every sample workflow to product language', async () => {
  for (const row of (await work.list()).rows) {
    const flow = await progress.workflows(row.id);
    const displayed = JSON.stringify([row.status, flow]);
    expect(displayed).not.toMatch(/\b(?:commit|prompt|transcript|repository|tool call|code review)\b|\.(?:ts|tsx|js|yaml)\b/i);
    expect(!!flow.length).toBe(row.status?.bucket !== 'open');
  }
});

it('returns tree order with the full path of ancestors', async () => {
  const areas = sampleAreas([
    { id: '3', parent: '2', name: 'Rates' },
    { id: '1', name: 'Products' },
    { id: '2', parent: '1', name: 'Cards' },
  ]);
  const tree = await areas.tree();
  expect(tree.canAddRoot).toBe(false);
  expect(tree.areas[0]).toMatchObject({ version: 1, order: 0, parentId: null, archived: false, canAdd: false });
  expect(tree.areas[1]).toMatchObject({ parentId: '1', canAdd: true });
  expect(tree.areas).toMatchObject([
    { id: '1', name: 'Products', ancestors: [] },
    { id: '2', name: 'Cards', ancestors: ['1'] },
    { id: '3', name: 'Rates', ancestors: ['1', '2'] },
  ]);
});

it('addresses a question to the person who must act, independently of authorship', async () => {
  const reader = factory(waiting.person);
  const creator = factory(waiting.creator.id);
  const stations = await reader.progress.stations();
  expect((await reader.work.request(waiting.id)).status)
    .toMatchObject({ bucket: 'flight', waitingOn: 'you', current: stations[0] });
  expect((await creator.work.request(waiting.id)).status.waitingOn).toBe('delivery');
  const meaning = async (progress: typeof reader.progress) =>
    (await progress.workflows(waiting.id))[0]?.stations[0]?.activities[0]?.meaning;
  expect(await meaning(reader.progress)).toBe(waiting.question);
  expect(await meaning(creator.progress)).not.toBe(waiting.question);
});

it('gives the same ordered stations and states on the page and in the overview', async () => {
  const { work, progress } = factory(waiting.person);
  const { rows } = await work.list();
  const row = rows.find(item => item.id === waiting.id);
  const [flow] = await progress.workflows(waiting.id);
  expect(flow?.stations.map(item => item.name)).toEqual(await progress.stations());
  expect(flow?.stations.map(item => item.state)).toEqual(row?.status.states);
  expect(flow?.stations[0]?.activities[0]?.outcome).toBe('current');
});

it('returns in-flight and past matches and unique other neighbours', async () => {
  const { similar: matches, nearby: neighbours } = (await work.related(['RQ-142']))['RQ-142']!;
  const similar = matches.map(item => item.id);
  const nearby = neighbours.map(item => item.id);
  expect(matches[0]).not.toHaveProperty('text');
  expect(similar).toEqual(expect.arrayContaining(['RQ-144', 'RQ-101']));
  expect(nearby).toContain('RQ-141');
  const ids = [...similar, ...nearby];
  expect(ids).not.toContain('RQ-142');
  expect(new Set(ids).size).toBe(ids.length);
});
