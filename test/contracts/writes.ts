import { expect, it } from 'vitest';
import type { Fixture } from './fixture';
import type { Draft } from '@/domains/work-items/core/ports/writes';
import { maxBytes } from '@/domains/work-items/core/services/validation';

export const upload = { name: 'card.txt', contentType: 'text/plain', data: new Uint8Array([65]) };

export function writeContract({ ids, connect, op }: Fixture) {
  function makeDraft(): Draft {
    return { kind: 'Request', title: 'Show the rate', text: 'On the new card', areas: [ids.area] };
  }

  it('replays creation and notes once and refuses changed payloads', async () => {
    const { writes } = await connect();
    const draft = makeDraft();
    const first = op();
    const id = await writes.create(first, draft);
    const second = await connect();
    expect(await second.writes.create(first, draft)).toBe(id);
    expect((await second.work.list()).rows.filter(row => row.id === id)).toHaveLength(1);
    expect((await second.work.request(id)).status.bucket).toBe('open');
    await expect(writes.create(first, { ...draft, title: 'Other' })).rejects.toMatchObject({ code: 'INVALID' });
    const key = op();
    const note = await writes.note(key, id, 'Please include fees');
    expect(await writes.note(key, id, 'Please include fees')).toEqual(note);
    await expect(writes.note(key, id, 'Other text')).rejects.toMatchObject({ code: 'INVALID' });
    expect((await second.work.request(id)).notes).toEqual([note]);
  });

  it('creates without a project, keeps its areas and refuses more than 20 areas', async () => {
    const draft = makeDraft();
    const { writes, work } = await connect();
    const id = await writes.create(op(), draft);
    expect(await work.request(id)).toMatchObject({ kind: 'Request', areas: draft.areas });
    await expect(writes.create(op(), { ...draft, areas: Array(21).fill(ids.area) })).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('saves one edit, replays it and rejects an older edit', async () => {
    const { writes, work } = await connect();
    const id = await writes.create(op(), makeDraft());
    const original = await work.request(id);
    expect(original.version).toBeTruthy();
    const change = { title: 'Export', text: 'Export as CSV', areas: [ids.destination], version: original.version! };
    const key = op();
    await writes.edit(key, id, change);
    await writes.edit(key, id, change);
    const saved = await work.request(id);
    expect(saved.version).not.toBe(original.version);
    expect(saved).toMatchObject({ title: change.title, text: change.text, areas: change.areas });
    await expect(writes.edit(op(), id, change)).rejects.toMatchObject({ code: 'INVALID', reason: 'stale_version' });
  });

  it('checks the person and the place on every write', async () => {
    const draft = makeDraft();
    const { writes } = await connect('viewer');
    await expect(connect('requester', ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    for (const [port, code] of [[writes, 'NOT_ALLOWED']] as const) {
      await expect(port.create(op(), draft)).rejects.toMatchObject({ code });
      await expect(port.note(op(), ids.request, 'A note')).rejects.toMatchObject({ code });
      await expect(port.attach(op(), ids.request, upload)).rejects.toMatchObject({ code });
    }
  });

  it('shares files with request readers only and checks size, type and replayed bytes', async () => {
    const { writes } = await connect();
    const id = ids.request;
    const key = op();
    const file = await writes.attach(key, id, upload);
    expect(await writes.attach(key, id, upload)).toEqual(file);
    for (const role of ['requester', 'owner', 'viewer'] as const) {
      const { work, files } = await connect(role);
      expect((await work.request(id)).files).toContainEqual(file);
      expect(await files.read(id, file.id)).toEqual(upload);
      await expect(files.read(ids.waiting, file.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    await expect(connect('requester', ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    for (const patch of [{ data: new Uint8Array(maxBytes + 1) }, { contentType: 'text/html' }]) {
      await expect(writes.attach(op(), id, { ...upload, ...patch })).rejects.toMatchObject({ code: 'INVALID' });
    }
  });
}
