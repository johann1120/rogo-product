import { expect, it } from 'vitest';
import { apiProgress, mapStatus } from '@/domains/progress/infrastructure/api/progress';
import { story } from '@/domains/progress/core/services/story';
import {
  createSiteApi, siteActivitySchema, siteReleasedSchema, siteStationIdSchema,
  siteStationStateSchema, siteStatusSchema, type SiteActivity,
} from '@/shared/core-api';
import { stations, status, workflow } from './core/fake-progress';

const at = '2026-12-05T10:00:00Z';
const earlier = '2026-12-02T15:00:00Z';
const base = status('design_review', at);
const place = { productId: 'cards', projectId: 'web' };

function client(data: unknown) {
  const urls: URL[] = [];
  const { call } = createSiteApi({
    baseUrl: 'https://core.test', headers: () => ({}),
    fetch: async url => {
      urls.push(new URL(String(url)));
      return Response.json({ data });
    },
  });
  return { progress: apiProgress(call, place), urls };
}

it('translates every station id to a name and reads the ordered station list for the place', async () => {
  const names = siteStationIdSchema.options.map(station => mapStatus({ ...base, station }).current);
  expect(names).toEqual(['Intake', 'Queued', 'Design', 'Design review', 'Plan', 'Plan review', 'Build', 'Final review', 'Done']);
  expect(mapStatus({ ...base, station: null }).current).toBeNull();
  const { progress, urls } = client({ stations: [...stations].reverse() });
  expect(await progress.stations()).toEqual([...names].reverse());
  expect(String(urls[0])).toBe('https://core.test/site/v1/products/cards/progress/stations?project=web');
});

it('translates every bucket, release, station and waiting state from the copy', () => {
  expect(siteStatusSchema.shape.bucket.options.map(bucket => mapStatus({ ...base, bucket }).bucket))
    .toEqual(['open', 'flight', 'done']);
  expect(siteReleasedSchema.shape.state.options.map(state => mapStatus({ ...base, released: { state, at: null } }).released))
    .toEqual([true, false, false]);
  expect(siteStationStateSchema.options.map(state => mapStatus({ ...base, stations: [{ id: 'plan', state }] }).states[0]))
    .toEqual(['done', 'current', 'ahead', 'skipped']);
  const waiting = [...siteStatusSchema.shape.waitingOn.unwrap().options, null];
  expect(waiting.map(waitingOn => mapStatus({ ...base, waitingOn }).waitingOn)).toEqual(['delivery', 'you', null]);
});

it('keeps Core’s exact freshness, null change time and person-specific wording', () => {
  expect(mapStatus({ ...base, label: 'Needs you', waitingOn: 'you', upToDate: false, changedAt: null })).toEqual({
    current: 'Design review', bucket: 'flight', behind: true, computedAt: at, changed: null,
    label: 'Needs you', waitingOn: 'you', released: false, summary: base.sentence,
    states: ['done', 'done', 'done', 'current', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead'],
  });
});

it('keeps two changes in Core order, each with its own status and only its known dates', async () => {
  const completed = workflow({ ...status('done', at), released: { state: 'released', at } }).changes[0]!;
  const active = workflow({ ...base, upToDate: false, changedAt: null }).changes[0]!;
  const { progress, urls } = client({
    changes: [{ ...completed, startedAt: earlier }, { ...active, startedAt: null }], computedAt: at, upToDate: true,
  });
  const flows = await progress.workflows('change');
  expect(String(urls[0])).toBe('https://core.test/site/v1/products/cards/requests/change/workflow?project=web');
  expect(flows).toMatchObject([
    { started: earlier, released: at, status: { current: 'Done', released: true, behind: false } },
    { started: null, status: { current: 'Design review', released: false, behind: true, changed: null } },
  ]);
  const entries = story(flows[1]!, { name: 'Ada', text: 'What is the rate?', date: earlier });
  expect(entries[0]).toMatchObject({ date: null, label: 'Design review' });
  expect(entries.some(entry => entry.label === 'Work started')).toBe(false);
});

it('preserves available changes when legacy rows lack status and carries workflow staleness', async () => {
  const change = workflow(base).changes[0]!;
  const { progress } = client({
    changes: [{ ...change, status: undefined }, change], computedAt: at, upToDate: false,
  });
  expect(await progress.workflows('change')).toMatchObject([{ status: { behind: true } }]);
});

it('distinguishes an unstarted request from a legacy workflow with no usable status', async () => {
  const change = workflow(base).changes[0]!;
  const data = { computedAt: at, upToDate: true };
  expect(await client({ ...data, changes: [] }).progress.workflows('empty')).toEqual([]);
  const legacy = { ...data, changes: [{ ...change, status: undefined }] };
  await expect(client(legacy).progress.workflows('old')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
});

it('uses the workflow’s own station names and orders simultaneous decisions across stations', async () => {
  const change = workflow(base).changes[0]!;
  const decision = change.stations.find(item => item.id === 'design')!.activities[0]!;
  const stations = change.stations.map(item => item.id !== base.station ? item : {
    ...item, name: 'Review', activities: [{ ...decision, name: 'Final check' }],
  });
  const { progress } = client({ computedAt: at, upToDate: true, changes: [{ ...change, stations }] });
  const [flow] = await progress.workflows('change');
  expect(flow!.status.current).toBe('Review');
  const entries = story(flow!, { name: 'Ada', text: 'Show the full rate', date: earlier });
  expect(entries.slice(1, 3).map(entry => entry.label)).toEqual(['Final check', decision.name]);
});

it('translates every activity outcome, repeated rounds and parallel work and recognizes partly done stations', async () => {
  function activity(outcome: SiteActivity['outcome'], rounds = 1, sideBySide = false): SiteActivity {
    return {
      name: 'Sizing', outcome, happened: 'Sized', decided: 'Small', next: 'Review', means: 'Soon',
      finishedAt: outcome === 'running' ? null : at, rounds, sideBySide,
    };
  }
  const activities = [
    ...siteActivitySchema.shape.outcome.options.map(outcome => activity(outcome)),
    activity('done', 2), activity('done', 1, true),
  ];
  const change = workflow(base).changes[0]!;
  const { progress } = client({
    computedAt: at, upToDate: true, changes: [{
      ...change, stations: change.stations.map(station => {
        if (station.id === 'design_review') return { ...station, activities, summary: 'Checking the fit.' };
        if (station.id === 'plan') return { ...station, activities: [activity('done')] };
        return station;
      }),
    }],
  });
  const [flow] = await progress.workflows('change');
  const review = flow!.stations.find(station => station.name === 'Design review')!;
  expect(review.summary).toBe('Checking the fit.');
  expect(review.activities.map(item => item.outcome)).toEqual(['current', 'done', 'skipped', 'sent back', 'sent back', 'side by side']);
  expect(review.activities[1]).toMatchObject({
    name: 'Sizing', happened: 'Sized', decision: 'Small', next: 'Review', meaning: 'Soon', finished: at,
  });
  expect(flow!.stations.find(station => station.name === 'Plan')!.state).toBe('partly done');
  expect(flow!.status.states).toEqual(flow!.stations.map(station => station.state));
});
