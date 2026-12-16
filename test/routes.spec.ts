import { afterEach, describe, expect, it, vi } from 'vitest';
import { sources, useSource } from './source';
import { resolvePlace } from '@/app/resolve';
import { GET as events } from '@/app/[place]/events/route';
import { GET as image } from '@/app/[place]/conversations/[id]/[image]/route';
import { GET as file } from '@/app/[place]/work/[id]/files/[file]/route';
import { upload } from './contracts/writes';
import type { EventPage } from '@/platform/events/port';

afterEach(() => { vi.unstubAllEnvs(); });
const get = new Request('http://localhost/');
describe.each(sources)('%s routes', source => {
  it('returns only a file in its request and place, without caching', async () => {
    const { ids, op, switchRole } = useSource(source);
    const place = ids.product;
    const { writes } = await resolvePlace(place);
    const added = await writes.attach(op(), ids.request, upload);
    switchRole('viewer');
    const read = (key: string, id: string) => file(get, { params: Promise.resolve({ place: key, id, file: added.id }) });
    const reply = await read(place, ids.request);
    expect(reply.status).toBe(200);
    expect(reply.headers.get('cache-control')).toContain('no-store');
    expect(reply.headers.get('content-type')).toBe(upload.contentType);
    expect(new Uint8Array(await reply.arrayBuffer())).toEqual(upload.data);
    expect((await read(place, ids.waiting)).status).toBe(404);
    expect((await read(place + '~' + ids.otherProject, ids.request)).status).toBe(404);
  });

  it('serves the private image to its owner only', async () => {
    const { ids, op, switchRole } = useSource(source);
    const place = ids.product;
    const { assistant } = await resolvePlace(place);
    const { id } = await assistant.open(op(), { kind: 'product', id: place });
    await assistant.send(op(), id, 'Fit the annual rate on the card');
    await assistant.events(id, 0);
    const updates = await assistant.events(id, 0);
    const question = updates.events.find(turn => turn.question)!.question!;
    await assistant.answer(op(), id, {
      questionId: question.id,
      answers: question.questions.map(({ id: questionId, choices }) => choices.length
        ? { questionId, choiceId: choices[0]!.id } : { questionId, text: 'Phone' }),
    });
    const turn = (await assistant.events(id, 0)).events.find(turn => turn.images?.length)!;
    const request = () => image(get, { params: Promise.resolve({ place, id, image: turn.images![0]!.fileId }) });
    const reply = await request();
    expect(reply.status).toBe(200);
    expect(reply.headers.get('cache-control')).toContain('no-store');
    expect(reply.headers.get('content-type')).toBe(source === 'core' ? 'image/png' : 'image/svg+xml');
    expect((await reply.arrayBuffer()).byteLength).toBeGreaterThan(0);
    switchRole('owner');
    expect((await request()).status).toBe(404);
  });

  it('uses the same opaque cursor for polling and the held feed and cancels upstream', async () => {
    const { ids, op, send } = useSource(source);
    const place = ids.product;
    const { cursor, writes } = await resolvePlace(place);
    const url = 'http://localhost/events?after=' + encodeURIComponent(cursor);
    const params = Promise.resolve({ place });
    const reply = await events(new Request(url, { headers: { accept: 'text/event-stream' } }), { params });
    expect(reply.headers.get('cache-control')).toContain('no-store');
    expect(reply.headers.get('content-type')).toBe('text/event-stream');
    const reader = reply.body!.getReader();
    const next = async (): Promise<EventPage> => JSON.parse(new TextDecoder().decode((await reader.read()).value).slice(6));
    try {
      expect((await next()).cursor).toBe(cursor);
      await writes.note(op(), ids.request, 'Update');
      const page = await next();
      expect(page.events).toContainEqual({ type: 'request.changed', id: ids.request });
      const poll = await events(new Request(url), { params });
      expect(poll.headers.get('cache-control')).toContain('no-store');
      expect(await poll.json()).toEqual(page);
    } finally {
      await reader.cancel();
    }
    if (source === 'core') {
      const held = send.mock.calls.find(([input]) => String(input).includes('/events?') && !String(input).includes('wait=0'));
      expect(held?.[1]?.signal?.aborted).toBe(true);
    }
  });
});
