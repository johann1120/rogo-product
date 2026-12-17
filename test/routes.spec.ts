import { afterEach, describe, expect, it, vi } from 'vitest';
import { sources, useSource } from './source';
import { resolvePlace } from '@/app/resolve';
import { GET as events } from '@/app/[place]/events/route';
import { GET as conversationFile } from '@/app/[place]/conversations/[id]/[file]/route';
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

  it('serves every file of the conversation to its owner only, inline or as a download', async () => {
    const { ids, op, switchRole } = useSource(source);
    const place = ids.product;
    const { assistant } = await resolvePlace(place);
    const { id } = await assistant.current();
    const data = new TextEncoder().encode('# Rate notes');
    const sent = await assistant.upload({ name: 'rate notes (1).md', contentType: 'text/markdown', data });
    await assistant.send(op(), id, 'Fit the annual rate on the card', [], [sent.id]);
    await assistant.events(id, 0);
    const updates = await assistant.events(id, 0);
    const question = updates.events.find(turn => turn.question)!.question!;
    await assistant.answer(op(), id, {
      questionId: question.id,
      answers: question.questions.map(({ id: questionId, choices }) => choices.length
        ? { questionId, choiceId: choices[0]!.id } : { questionId, text: 'Phone' }),
    });
    const turn = (await assistant.events(id, 0)).events.find(turn => turn.images?.length)!;
    const read = (file: string, query = '') =>
      conversationFile(new Request('http://localhost/' + query), { params: Promise.resolve({ place, id, file }) });
    const image = await read(turn.images![0]!.fileId);
    expect(image.status).toBe(200);
    expect(image.headers.get('cache-control')).toContain('no-store');
    expect(image.headers.get('content-security-policy')).toBe("default-src 'none'");
    expect(image.headers.get('x-content-type-options')).toBe('nosniff');
    expect(image.headers.get('content-disposition')).toBe('inline');
    expect(image.headers.get('content-type')).toBe(source === 'core' ? 'image/png' : 'image/svg+xml');
    expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(0);
    const notes = await read(sent.id, '?download=1');
    expect(notes.status).toBe(200);
    expect(notes.headers.get('content-type')).toBe('text/markdown');
    expect(notes.headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''rate%20notes%20%281%29.md");
    expect(new Uint8Array(await notes.arrayBuffer())).toEqual(data);
    expect((await read('unknown')).status).toBe(404);
    switchRole('owner');
    expect((await read(sent.id)).status).toBe(404);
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
