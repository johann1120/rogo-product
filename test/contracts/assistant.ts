import { expect, it } from 'vitest';
import type { Turn } from '@/domains/assistant/core/ports/assistant';
import type { Fixture } from './fixture';

export function assistantContract({ connect, ids, op, revoke, scripted }: Fixture) {
  it('keeps the conversation private to the same person', async () => {
    const { assistant } = await connect();
    const thread = await assistant.current();
    expect((await (await connect()).assistant.current()).id).toBe(thread.id);
    const owner = (await connect('owner')).assistant;
    expect((await owner.history()).threads.map(item => item.id)).not.toContain(thread.id);
    await expect(owner.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(owner.send(op(), thread.id, 'Change')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await assistant.events(thread.id, 0)).thread.id).toBe(thread.id);
  });

  it('refuses a Viewer and checks permission again after a grant changes', async () => {
    const thread = await (await connect()).assistant.current();
    const viewer = (await connect('viewer')).assistant;
    await expect(viewer.current()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.history()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.send(op(), thread.id, 'Try this')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await revoke();
    await expect((await connect()).assistant.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it('delivers one message per browser id and refuses different text under it', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    const key = op();
    const text = 'The annual rate is clipped.';
    await assistant.send(key, id, text);
    await assistant.send(key, id, text);
    await expect(assistant.send(key, id, 'Another message')).rejects.toMatchObject({ code: 'INVALID' });
    const { events, cursor } = await assistant.events(id, 0);
    expect(events.filter(turn => turn.message?.author === 'You' && turn.message.text === text)).toHaveLength(1);
    expect((await assistant.events(id, cursor)).events.every(event => event.sequence > cursor)).toBe(true);
  });

  it('keeps one conversation per person and place and leaves it out of history', async () => {
    const { assistant } = await connect();
    const current = await assistant.current();
    expect((await (await connect()).assistant.current()).id).toBe(current.id);
    expect((await (await connect('owner')).assistant.current()).id).not.toBe(current.id);
    const { threads: history, older } = await assistant.history();
    expect(older).toBeNull();
    expect(history.map(thread => thread.id)).not.toContain(current.id);
    expect(history.every(thread => thread.state === 'Ended')).toBe(true);
    await expect((await connect('viewer')).assistant.current()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it('starts a new conversation, ending the one before and keeping it in history', async () => {
    const { assistant } = await connect();
    const before = await assistant.current();
    await assistant.send(op(), before.id, 'Keep this one');
    const fresh = await assistant.start(before.subject);
    expect(fresh.id).not.toBe(before.id);
    expect(fresh.state).not.toBe('Ended');
    expect((await assistant.events(fresh.id, 0)).events).toEqual([]);
    expect((await (await connect()).assistant.current()).id).toBe(fresh.id);
    const ended = (await assistant.history()).threads.find(thread => thread.id === before.id);
    expect(ended?.state).toBe('Ended');
    await expect((await connect('viewer')).assistant.start(before.subject)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it.runIf(scripted)('answers what was done with a summary and the work activity chart', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'What was done this week?');
    let events = (await assistant.events(id, 0)).events;
    for (let poll = 0; poll < 10 && !events.some(turn => turn.activity); poll++) events = (await assistant.events(id, 0)).events;
    const shown = events.find(turn => turn.activity)?.activity;
    expect(shown?.rows.length).toBeGreaterThan(0);
    expect(shown?.totals.length).toBeGreaterThan(0);
    const rogo = shown?.rows.find(row => row.person === 'Rogo');
    expect(rogo?.request).toBeTruthy();
    expect(rogo?.requestedBy).toBeTruthy();
    expect(events.findIndex(turn => turn.message?.author === 'Agent' && turn.message.text.includes('Rogo')))
      .toBeLessThan(events.findIndex(turn => turn.activity));
  });

  it.runIf(scripted)('answers a request to draw with a titled Mermaid diagram', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Draw how a request moves');
    let events = (await assistant.events(id, 0)).events;
    for (let poll = 0; poll < 10 && !events.some(turn => turn.diagram); poll++) events = (await assistant.events(id, 0)).events;
    const drawn = events.find(turn => turn.diagram)?.diagram;
    expect(drawn?.title).toBe('How a request moves');
    expect(drawn?.kind).toBe('flowchart');
    expect(drawn?.source.startsWith('flowchart')).toBe(true);
  });

  it.runIf(scripted)('answers a UI change with a before and after mockup that only its owner can download', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Mock up the savings card at phone width');
    const mockup = async () => (await assistant.events(id, 0)).events.find(turn => turn.mockup)?.mockup;
    await expect.poll(mockup, { timeout: 6000 }).toBeDefined();
    const shown = (await mockup())!;
    expect(shown.title).toBe('Full rate on narrow savings cards');
    const download = await assistant.file(id, shown.fileId);
    expect(download.contentType).toBe('text/html');
    const html = new TextDecoder().decode(download.data);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('data-mockup="before"');
    expect(html).toContain('data-mockup="after"');
    expect(html).not.toMatch(/<(script|a|form)\b/i);
    const other = (await connect('owner')).assistant;
    const theirs = await other.current();
    await expect(other.file(id, shown.fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(other.file(theirs.id, shown.fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('sends what the person is viewing and their files once, keyed on all three', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    const data = new TextEncoder().encode('# Notes');
    const file = await assistant.upload({ name: 'notes.md', contentType: 'text/markdown', data });
    expect(file).toMatchObject({ name: 'notes.md', contentType: 'text/markdown', bytes: data.byteLength });
    const key = op();
    const viewing = [{ kind: 'area', id: ids.area }] as const;
    await assistant.send(key, id, 'See these notes', [...viewing], [file.id]);
    await assistant.send(key, id, 'See these notes', [...viewing], [file.id]);
    await expect(assistant.send(key, id, 'See these notes', [...viewing], [])).rejects.toMatchObject({ code: 'INVALID' });
    const sent = (await assistant.events(id, 0)).events.filter(turn => turn.message?.author === 'You');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.viewing).toHaveLength(1);
    expect(sent[0]!.files).toEqual([file]);
    expect((await assistant.file(id, file.id)).data).toEqual(data);
    await expect(assistant.send(op(), id, 'Missing', [{ kind: 'request', id: ids.missing }])).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const other = (await connect('owner')).assistant;
    const theirs = await other.current();
    await expect(other.send(op(), theirs.id, 'Not mine', [], [file.id])).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect((await connect('viewer')).assistant.upload({ name: 'a.md', contentType: 'text/markdown', data }))
      .rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it.runIf(scripted)('lists the files the agent made and downloads them for their owner only', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Export the requests');
    const file = async () => (await assistant.events(id, 0)).events.find(turn => turn.file)?.file;
    await expect.poll(file, { timeout: 6000 }).toBeDefined();
    const made = (await file())!;
    const listed = await assistant.files(id);
    expect(listed).toEqual([expect.objectContaining({ kind: 'document', from: 'agent', id: made.id, key: made.key, format: 'csv', version: 1, versions: [] })]);
    const download = await assistant.file(id, made.id);
    expect(download.contentType).toBe('text/csv');
    expect(new TextDecoder().decode(download.data)).toContain(',');
    const other = (await connect('owner')).assistant;
    await expect(other.file(id, made.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(assistant.file(id, crypto.randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.runIf(scripted)('makes the file in the format asked for and serves it with that type', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Export the requests as a PDF');
    const file = async () => (await assistant.events(id, 0)).events.find(turn => turn.file)?.file;
    await expect.poll(file, { timeout: 6000 }).toBeDefined();
    const made = (await file())!;
    expect(made.format).toBe('pdf');
    expect(await assistant.files(id)).toEqual([expect.objectContaining({ id: made.id, format: 'pdf' })]);
    const download = await assistant.file(id, made.id);
    expect(download.contentType).toBe('application/pdf');
    expect(new TextDecoder().decode(download.data.slice(0, 5))).toBe('%PDF-');
  });

  it.runIf(scripted)('stops a running turn for its owner once and leaves an idle one alone', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Mock up the savings card, slowly');
    await expect((await connect('owner')).assistant.stop(id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect((await connect('viewer')).assistant.stop(id)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await assistant.stop(id);
    const { thread, events, cursor } = await assistant.events(id, 0);
    expect(events.at(-1)?.notice).toBe('Stopped');
    expect(thread.state).toBe('Waiting for you');
    expect(events.some(turn => turn.mockup)).toBe(false);
    await assistant.stop(id);
    const later = await assistant.events(id, cursor);
    expect(later.events.filter(turn => turn.notice === 'Stopped')).toEqual([]);
  });

  it.runIf(scripted)('queues a next message behind the running turn and refuses its id at another priority', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Mock up the savings card, slowly');
    const queued = op();
    await assistant.send(queued, id, 'Then show the fees', [], [], 'next');
    await assistant.send(queued, id, 'Then show the fees', [], [], 'next');
    await expect(assistant.send(queued, id, 'Then show the fees', [], [], 'now')).rejects.toMatchObject({ code: 'INVALID' });
    const turns = async () => (await assistant.events(id, 0)).events;
    await expect.poll(async () => (await turns()).some(turn => turn.message?.text === 'Then show the fees'), { timeout: 6000 }).toBe(true);
    const events = await turns();
    const first = events.findIndex(turn => turn.message?.author === 'You');
    const answered = events.findIndex((turn, index) => index > first && !turn.message?.author.startsWith('You'));
    const next = events.findIndex(turn => turn.message?.text === 'Then show the fees');
    expect(answered).toBeGreaterThan(first);
    expect(next).toBeGreaterThan(answered);
    expect(events.filter(turn => turn.message?.text === 'Then show the fees')).toHaveLength(1);
    expect(events.some(turn => turn.notice === 'Stopped')).toBe(false);
  });

  it.runIf(scripted)('steers a running turn with a now message and shows no stop', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Mock up the savings card, slowly');
    await assistant.send(op(), id, 'Only the rate, please', [], [], 'now');
    const { events } = await assistant.events(id, 0);
    const mine = events.filter(turn => turn.message?.author === 'You').map(turn => turn.message!.text);
    expect(mine).toEqual(['Mock up the savings card, slowly', 'Only the rate, please']);
    expect(events.some(turn => turn.notice === 'Stopped' || turn.mockup)).toBe(false);
  });

  it.runIf(scripted)('lists every file of a conversation for its owner, after it ended and 50 more began', async () => {
    const { assistant } = await connect();
    const thread = await assistant.current();
    const data = new TextEncoder().encode('# Notes');
    const upload = await assistant.upload({ name: 'notes.md', contentType: 'text/markdown', data });
    const turn = (find: (turn: Turn) => boolean) => expect.poll(async () => (await assistant.events(thread.id, 0)).events.some(find), { timeout: 6000 }).toBe(true);
    await assistant.send(op(), thread.id, 'Mock up the savings card', [], [upload.id]);
    await turn(item => !!item.mockup);
    await assistant.send(op(), thread.id, 'Export the requests');
    await turn(item => !!item.file);
    const listed = await assistant.files(thread.id);
    expect(listed.map(file => [file.kind, file.from]).toSorted()).toEqual([
      ['document', 'agent'], ['mockup', 'agent'], ['upload', 'person'],
    ]);
    expect(listed.map(file => file.at)).toEqual(listed.map(file => file.at).toSorted().toReversed());
    expect(listed.find(file => file.kind === 'upload')).toMatchObject({ id: upload.id, name: 'notes.md', contentType: 'text/markdown', bytes: data.byteLength });
    const mockup = listed.find(file => file.kind === 'mockup')!;
    expect(mockup).toMatchObject({ title: 'Full rate on narrow savings cards' });
    for (let count = 0; count < 51; count++) await assistant.start(thread.subject);
    expect(await assistant.files(thread.id)).toEqual(listed);
    expect((await assistant.file(thread.id, mockup.id)).contentType).toBe('text/html');
    expect((await assistant.file(thread.id, upload.id)).data).toEqual(data);
    const other = (await connect('owner')).assistant;
    await expect(other.files(thread.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(other.file(thread.id, upload.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect((await connect('viewer')).assistant.files(thread.id)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    const fresh = await assistant.current();
    await expect(assistant.file(fresh.id, upload.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await assistant.files(fresh.id)).toEqual([]);
  });

  it('names a conversation, clears the name and keeps the subject as its title, also after it ended', async () => {
    const { assistant } = await connect();
    const thread = await assistant.current();
    expect(thread.pinned).toBe(false);
    expect(thread.name).toBeUndefined();
    const named = await assistant.rename(thread.id, '  Fees on phones  ');
    expect(named).toMatchObject({ id: thread.id, name: 'Fees on phones', title: thread.title, subject: thread.subject });
    expect((await (await connect()).assistant.current()).name).toBe('Fees on phones');
    expect((await assistant.events(thread.id, 0)).thread.name).toBe('Fees on phones');
    const cleared = await assistant.rename(thread.id, null);
    expect(cleared.name).toBeUndefined();
    expect(cleared.title).toBe(thread.title);
    await assistant.start(thread.subject);
    const late = await assistant.rename(thread.id, 'Kept for later');
    expect(late).toMatchObject({ name: 'Kept for later', state: 'Ended' });
    expect((await assistant.history()).threads.find(item => item.id === thread.id)?.name).toBe('Kept for later');
    await expect(assistant.rename(thread.id, ' ')).rejects.toMatchObject({ code: 'INVALID' });
    await expect(assistant.rename(thread.id, 'x'.repeat(81))).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('pins and unpins, listing the pinned on the first page last pinned first, also beyond its 50', async () => {
    const { assistant } = await connect();
    const first = await assistant.current();
    expect((await assistant.pin(first.id, true)).pinned).toBe(true);
    const second = await assistant.start(first.subject);
    await assistant.pin(second.id, true);
    for (let count = 0; count < 51; count++) await assistant.start(first.subject);
    const page = await assistant.history();
    expect(page.pinned.map(item => item.id)).toEqual([second.id, first.id]);
    expect(page.pinned.every(item => item.pinned && item.state === 'Ended')).toBe(true);
    expect(page.threads.map(item => item.id)).not.toContain(first.id);
    expect(page.older).not.toBeNull();
    const later = await assistant.history(page.older!);
    expect(later.pinned).toEqual([]);
    expect(later.threads.map(item => item.id)).toContain(first.id);
    await assistant.pin(first.id, true);
    expect((await assistant.history()).pinned.map(item => item.id)).toEqual([first.id, second.id]);
    expect((await assistant.pin(second.id, false)).pinned).toBe(false);
    expect((await assistant.history()).pinned.map(item => item.id)).toEqual([first.id]);
    expect((await (await connect('owner')).assistant.history()).pinned).toEqual([]);
  });

  it('searches earlier conversations by name or subject in any case, before the page limit', async () => {
    const { assistant } = await connect();
    const first = await assistant.current();
    expect(first.title).toBeTruthy();
    await assistant.rename(first.id, 'Quarterly fees');
    for (let count = 0; count < 51; count++) await assistant.start(first.subject);
    const found = await assistant.history(undefined, '  QUARTERLY ');
    expect(found.threads.map(item => item.id)).toEqual([first.id]);
    expect(found.older).toBeNull();
    const bySubject = await assistant.history(undefined, first.title.toUpperCase());
    expect(bySubject.threads.length).toBeGreaterThan(0);
    expect(bySubject.threads.every(item => item.title.toLowerCase().includes(first.title.toLowerCase()))).toBe(true);
    await assistant.pin(first.id, true);
    expect((await assistant.history(undefined, 'quarterly')).pinned.map(item => item.id)).toEqual([first.id]);
    expect(await assistant.history(undefined, 'no conversation is called this')).toEqual({ threads: [], older: null, pinned: [] });
    await expect(assistant.history(undefined, 'x'.repeat(101))).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('refuses renaming or pinning another person’s conversation', async () => {
    const { assistant } = await connect();
    const thread = await assistant.current();
    const other = (await connect('owner')).assistant;
    await expect(other.rename(thread.id, 'Mine now')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(other.pin(thread.id, true)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const viewer = (await connect('viewer')).assistant;
    await expect(viewer.rename(thread.id, 'Mine now')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.pin(thread.id, true)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(assistant.rename(crypto.randomUUID(), 'Missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const after = await assistant.current();
    expect(after).toMatchObject({ id: thread.id, pinned: false });
    expect(after.name).toBeUndefined();
  });
}
