import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function assistantContract({ connect, ids, op, revoke }: Fixture) {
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

  it('answers what was done with a summary and the work activity chart', async () => {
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

  it('answers a request to draw with a titled Mermaid diagram', async () => {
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

  it('lists the files the agent made and downloads them for their owner only', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.current();
    await assistant.send(op(), id, 'Export the requests');
    const file = async () => (await assistant.events(id, 0)).events.find(turn => turn.file)?.file;
    await expect.poll(file, { timeout: 6000 }).toBeDefined();
    const made = (await file())!;
    const listed = await assistant.files(id);
    expect(listed).toEqual([expect.objectContaining({ id: made.id, key: made.key, format: 'csv', version: 1, versions: [] })]);
    const download = await assistant.file(id, made.id);
    expect(download.contentType).toBe('text/csv');
    expect(new TextDecoder().decode(download.data)).toContain(',');
    const other = (await connect('owner')).assistant;
    await expect(other.file(id, made.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(assistant.file(id, crypto.randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('makes the file in the format asked for and serves it with that type', async () => {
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
}
