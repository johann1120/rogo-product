import { expect, it } from 'vitest';
import { GET } from '@/app/[place]/events/route';
import { resolvePlace } from '@/app/resolve';
import { eventLog } from '@/platform/events/sample';
import type { Change } from '@/platform/events/port';
import { draft } from './sample-fixture';

function create() {
  const log = eventLog(6);
  return { feed: log.forPlace('visuals', ['studio'], 'p1', true), emit: log.emit };
}

const read = (query: string, accept = 'application/json') =>
  GET(new Request('http://localhost/visuals/events?' + query, { headers: { accept } }),
    { params: Promise.resolve({ place: 'visuals' }) });

it.each(['after=', 'after=1&after=2', 'after=' + 'x'.repeat(81)])('rejects %s', async query => {
  expect((await read(query)).status).toBe(400);
});

it('streams the same pages as polling and includes writes after connection', async () => {
  const { writes } = await resolvePlace('visuals');
  const id = await writes.create('create', draft);
  const page = await (await read('after=0')).json();
  expect(page.events).toEqual([{ type: 'request.created', id }]);
  const stream = await read('after=0', 'text/event-stream');
  expect(stream.headers.get('content-type')).toBe('text/event-stream');
  const reader = stream.body!.getReader();
  const next = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value).slice(6));
  try {
    expect(await next()).toEqual(page);
    await writes.note('note', id, 'More');
    expect(await next()).toEqual(await (await read('after=' + page.cursor)).json());
  } finally {
    await reader.cancel();
  }
});

it('delivers only ids and sequence within the selected place and private conversation', async () => {
  const { feed, emit } = create();
  const changes: Change[] = [
    { type: 'request.created', id: 'x' }, { type: 'request.changed', id: 'x' },
    { type: 'areas.changed' }, { type: 'conversation.event', id: 'private', sequence: 1 },
  ];
  emit(changes[0]!, 'studio');
  const first = await feed.after('0');
  expect(first.events).toEqual(changes.slice(0, 1));
  emit(changes[1]!, 'studio');
  emit(changes[2]!);
  emit(changes[3]!, 'visuals', 'p1');
  emit(changes[3]!, 'visuals', 'another');
  emit(changes[1]!, 'mobile');
  const result = await feed.after(first.cursor);
  expect(result.events).toEqual(changes.slice(1));
  expect((await feed.after(result.cursor)).events).toEqual([]);
  expect((await feed.after('old:1')).reread).toBe(true);
});

it('asks the caller to re-read when its position expired', async () => {
  const { feed, emit } = create();
  for (let n = 0; n < 10; n++) emit({ type: 'areas.changed' });
  const gap = await feed.after('1');
  expect(gap).toEqual({ reread: true, events: [], cursor: '10' });
  expect(await feed.after(gap.cursor)).toEqual({ reread: false, events: [], cursor: '10' });
});

it('passes through a decoded opaque cursor', async () => {
  const response = await read('after=' + encodeURIComponent('old:+/2='));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ reread: true, cursor: expect.any(String) });
});
