import { expect, it } from 'vitest';
import { compareRows } from '@/domains/work-items/core/services/list';
import { apiWork } from '@/domains/work-items/infrastructure/api/work';
import { mapStatus } from '@/domains/progress/infrastructure/api/progress';
import {
  createSiteApi, SITE_RELATED_IDS_MAX, siteRequestKindSchema, siteSeveritySchema, type SiteRequest,
} from '@/shared/core-api';
import { status } from './core/fake-progress';

const at = '2026-12-01T09:00:00Z';
const place = { productId: 'cards' };
const product = place;
const one: SiteRequest = {
  id: crypto.randomUUID(), kind: 'bug', number: 'B-3', title: 'Missing rate', text: 'The rate is cut off.',
  expected: 'See the full rate.', severity: 'high', createdBy: { id: 'a', name: 'Ada', me: true },
  createdAt: at, updatedAt: at, doneAt: null, areaIds: ['rates'], projectIds: ['private', 'app', 'web'],
  status: status('design_review', at),
};

function client(...replies: unknown[]) {
  const urls: URL[] = [];
  const bodies: unknown[] = [];
  const { call } = createSiteApi({
    baseUrl: 'https://core.test', headers: () => ({}),
    fetch: async (url, init) => {
      urls.push(new URL(String(url)));
      if (init?.body) bodies.push(JSON.parse(String(init.body)));
      return Response.json({ data: replies.shift() });
    },
  });
  return { call, urls, bodies };
}

it('filters legacy ideas and maps both unknown author ids', async () => {
  const requests = [...siteRequestKindSchema.options, 'request' as const].map((kind, i) => ({
    ...one, kind, number: kind === 'idea' ? null : one.number,
    createdBy: i === 0 ? one.createdBy : { id: i === 1 ? 'unknown' : 'unknown-a123456789012345', name: 'Unknown', me: false },
  }));
  const { call, urls } = client({ requests, olderDone: null });
  const { rows } = await apiWork(call, product, mapStatus).list();
  expect(rows.map(row => row.kind)).toEqual(['Request', 'Bug', 'Request']);
  expect(rows.map(row => row.creator)).toEqual([{ id: 'a', me: true, name: 'You' }, null, null]);
  expect(rows[2]).toMatchObject({ number: one.number, areas: ['rates'], asked: at });
  expect(urls[0]?.search).toBe('');
});

it('keeps bug expectations, notes and files for every Core severity', async () => {
  const notes = [{ id: 'n', text: 'Fixed', createdBy: one.createdBy, createdAt: at }];
  const files = [{ id: 'f', name: 'one.png', contentType: 'image/png', bytes: 3, createdAt: at }];
  expect(siteSeveritySchema.options).toEqual(['critical', 'high', 'medium', 'low']);
  for (const severity of siteSeveritySchema.options) {
    const { call, urls } = client({ ...one, severity, notes, files });
    expect(await apiWork(call, place, mapStatus).request(one.id)).toMatchObject({
      id: one.id, kind: 'Bug', expected: one.expected, text: one.text, notes, files,
      status: { current: 'Design review' },
    });
    expect(urls[0]?.pathname).toBe('/site/v1/products/cards/requests/' + one.id);
    expect(urls[0]?.search).toBe('');
  }
});

it('reads two older pages in order with exactly one before prefix on each cursor', async () => {
  const done = { ...one, status: status('done', at), doneAt: at };
  const { call, urls } = client(
    { requests: [one], olderDone: 'a_b-c' },
    { requests: [{ ...done, id: 'first' }], olderDone: 'next' },
    { requests: [{ ...done, id: 'second' }], olderDone: null },
  );
  const work = apiWork(call, place, mapStatus);
  const recent = await work.list();
  expect(recent.olderDone).toBe('before:a_b-c');
  const first = await work.list(recent.olderDone!);
  const second = await work.list(first.olderDone!);
  expect([...first.rows, ...second.rows].map(row => row.id)).toEqual(['first', 'second']);
  expect(second.olderDone).toBeNull();
  expect(urls.map(url => url.searchParams.get('done'))).toEqual([null, 'before:a_b-c', 'before:next']);
  expect(urls.every(url => url.searchParams.get('project') === null)).toBe(true);
});

it('sorts an unknown change date after dated work without using a computed time instead', async () => {
  const undated = { ...one, id: 'undated', status: { ...one.status, changedAt: null } };
  const { call } = client({ requests: [undated, one], olderDone: null });
  const { rows } = await apiWork(call, place, mapStatus).list();
  expect(rows.sort(compareRows).map(row => row.id)).toEqual([one.id, 'undated']);
});

it('reads similar requests across the product and returns only summaries with a status', async () => {
  const match = { ...one, reason: 'Same area' };
  const { call, urls } = client({ similar: [match, { ...match, id: 'old', status: undefined }] });
  const work = apiWork(call, product, mapStatus);
  expect(await work.similar('Rate & fee')).toEqual([{
    id: one.id, title: one.title, number: one.number, kind: 'Bug', status: mapStatus(one.status),
  }]);
  expect(urls[0]?.pathname).toBe('/site/v1/products/cards/requests/similar');
  expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({ text: 'Rate & fee' });
  expect(urls).toHaveLength(1);
});

it('keeps the first occurrence across both lists and leaves missing ids absent', async () => {
  const match = { ...one, id: 'match', reason: 'Same subject' };
  const nearby = { ...one, id: 'nearby' };
  const { call, urls, bodies } = client({ related: [{
    id: one.id, similar: [{ ...one, reason: 'Self' }, match, match], inFlight: [one, nearby, match, nearby],
  }] });
  const ids = [one.id, crypto.randomUUID()];
  const related = await apiWork(call, place, mapStatus).related(ids);
  expect(Object.keys(related)).toEqual([one.id]);
  expect(related[one.id]!.similar.map(row => row.id)).toEqual(['match']);
  expect(related[one.id]!.nearby.map(row => row.id)).toEqual(['nearby']);
  expect(bodies).toEqual([{ ids }]);
  expect(urls.map(url => url.search)).toEqual(['']);
});

it('never sends an empty or oversized batch and never splits the caller’s batch', async () => {
  const { call, urls } = client();
  const work = apiWork(call, place, mapStatus);
  expect(await work.related([])).toEqual({});
  await expect(work.related(Array.from({ length: SITE_RELATED_IDS_MAX + 1 }, () => crypto.randomUUID()))).rejects.toThrow();
  expect(urls).toHaveLength(0);
});

it('maps projects, their functional areas and each request’s, empty when Core has not determined them', async () => {
  const components = [{ projectId: 'app', key: 'k1' }];
  const { call, urls } = client(
    { requests: [{ ...one, components }, { ...one, id: crypto.randomUUID() }], olderDone: null },
    { projects: [{ projectId: 'app', name: 'App', components: [{ key: 'k1', label: 'Checkout' }] }] },
  );
  const work = apiWork(call, product, mapStatus);
  const { rows } = await work.list();
  expect(rows.map(row => [row.projectIds, row.functionalAreas])).toEqual([
    [['private', 'app', 'web'], components],
    [['private', 'app', 'web'], []],
  ]);
  expect(await work.projectAreas()).toEqual([{ projectId: 'app', name: 'App', areas: [{ key: 'k1', label: 'Checkout' }] }]);
  expect(urls[1]?.pathname).toBe('/site/v1/products/cards/components');
});
