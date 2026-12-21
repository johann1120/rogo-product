import { expect, it } from 'vitest';
import { createSiteApi, siteEventSchema, siteStreamFrameSchema, type SiteApiOptions } from '@/shared/core-api';
import { apiEvents } from '@/platform/events/api';
import type { EventPage } from '@/platform/events/port';

const place = { productId: 'p' };
const options = (fetch: typeof globalThis.fetch): SiteApiOptions => ({ baseUrl: 'https://core.test', headers: () => ({}), fetch });

it('polls without waiting, starts at the current cursor and skips an unrecognized event', async () => {
  const data = [
    { type: 'request.created', id: 'a' }, { type: 'request.changed', id: 'b' },
    { type: 'areas.changed' }, { type: 'work_proposal.created', id: 'd' }, { type: 'work_proposal.changed', id: 'd' },
    { type: 'conversation.event', id: 'c', seq: 42 },
  ];
  expect(siteEventSchema.options.map(event => event.shape.type.value)).toEqual(data.map(event => event.type));
  const calls: URL[] = [];
  const transport = options(async url => {
    calls.push(new URL(String(url)));
    return Response.json({ data: { events: [...data, { type: 'new.event' }], cursor: 'c/2', reread: false } });
  });
  const events = apiEvents(createSiteApi(transport).call, transport, place);
  expect((await events.after('')).cursor).toBe('c/2');
  expect(calls[0]?.searchParams.has('after')).toBe(false);
  expect(await events.after('A:+/1=')).toEqual({ events: [
    ...data.slice(0, 5), { type: 'conversation.event', id: 'c', sequence: 42 },
  ], cursor: 'c/2', reread: false });
  expect(Object.fromEntries(calls[1]!.searchParams)).toEqual({ wait: '0', after: 'A:+/1=' });
});

it('forwards exact event, heartbeat and reread cursors under the lifetime of the held stream', async () => {
  expect(siteStreamFrameSchema.options.map(frame => frame.shape.kind.value)).toEqual(['event', 'reread', 'heartbeat']);
  const stop = new AbortController();
  const frames = [
    { kind: 'heartbeat', cursor: 'start' },
    { kind: 'event', cursor: 'one', event: { type: 'areas.changed' } },
    { kind: 'event', cursor: 'two', event: { type: 'new.event' } },
    { kind: 'event', cursor: 'three', event: { type: 'conversation.event', id: 'c', seq: 3 } },
    { kind: 'reread', cursor: 'end' },
  ];
  const calls: [string, RequestInit | undefined][] = [];
  const transport = options(async (url, init) => {
    calls.push([String(url), init]);
    return new Response(frames.map(frame => 'data: ' + JSON.stringify(frame) + '\n\n').join(''));
  });
  const pages: EventPage[] = [];
  const events = apiEvents(createSiteApi(transport).call, transport, place);
  await events.follow!('start', stop.signal, page => {
    pages.push(page);
    if (page.reread) stop.abort();
  });
  expect(calls).toHaveLength(1);
  expect(calls[0]![0]).toBe('https://core.test/site/v1/products/p/events?after=start');
  expect(calls[0]![1]?.signal).toBe(stop.signal);
  expect(pages).toEqual([
    { cursor: 'start', reread: false, events: [] },
    { cursor: 'one', reread: false, events: [{ type: 'areas.changed' }] },
    { cursor: 'three', reread: false, events: [{ type: 'conversation.event', id: 'c', sequence: 3 }] },
    { cursor: 'end', reread: true, events: [] },
  ]);
});

it.each([401, 403, 404])('closes the held feed when Core returns %i', async status => {
  let calls = 0;
  const transport = options(async () => {
    calls++;
    return new Response(null, { status });
  });
  const events = apiEvents(createSiteApi(transport).call, transport, place);
  const pages: EventPage[] = [];
  await events.follow!('cursor', new AbortController().signal, page => pages.push(page));
  expect(calls).toBe(1);
  expect(pages).toEqual([]);
});
