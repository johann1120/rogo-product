import { expect, it } from 'vitest';
import type { Assistant, Reply, Subject, Turn } from '@/domains/assistant/core/ports/assistant';
import { createAssistantState, sampleAssistant } from '@/domains/assistant/infrastructure/sample';
import { messageBudget } from '@/domains/assistant/infrastructure/limits';
import { SiteError } from '@/shared/primitives/errors';
import { operations, type Receipts } from '@/shared/primitives/operations';
import { proposalSummary, proposalsOf } from '@/domains/assistant/core/services/proposals';
import type { Suggestion } from '@/domains/assistant/infrastructure/script';

function setup() {
  const state = createAssistantState();
  const receipts: Receipts = new Map();
  const created = new Map<string, Suggestion>();
  const changed: { id: string; sequence: number }[] = [];
  const revoked = new Set<string>();
  function connect(person = 'person', place = 'visuals', allowed = true) {
    return sampleAssistant({
      state, person, place, allowed, once: operations(receipts, person, place),
      describe(subject) {
        if (revoked.has(subject.id)) throw new SiteError('NOT_FOUND');
        return { title: subject.id, areas: [{ id: 'cards', name: 'Cards' }] };
      },
      create(proposal) {
        const id = crypto.randomUUID();
        created.set(id, proposal);
        return id;
      },
      remove(id) {
        if (!created.delete(id)) throw new SiteError('NOT_FOUND');
      },
      changed(id, sequence) { changed.push({ id, sequence }); },
    });
  }
  return { connect, created, changed, revoke(subject: Subject) { revoked.add(subject.id); } };
}

it('shares the daily ceiling across people and resets both limits at the stated UTC time', () => {
  const spend = messageBudget();
  const now = Date.parse('2026-12-15T18:30:00Z');
  const retryAt = '2026-12-16T00:00:00.000Z';
  for (const person of ['first', 'second', 'third']) {
    for (let i = 0; i < 40; i++) spend(person, now);
    expect(() => spend(person, now)).toThrow(expect.objectContaining({ code: 'LIMIT_REACHED', reason: expect.stringMatching(/your daily/), retryAt }));
  }
  expect(() => spend('fourth', now)).toThrow(expect.objectContaining({ code: 'LIMIT_REACHED', reason: expect.stringMatching(/site/), retryAt }));
  expect(() => spend('first', Date.parse(retryAt))).not.toThrow();
});

const product = { kind: 'product', id: 'visuals' } as const;
const area = { kind: 'area', id: 'cards' } as const;
const request = { kind: 'request', id: 'RQ-128' } as const;

function batchReply(batch: NonNullable<Turn['question']>, index = 0): Reply {
  return {
    questionId: batch.id,
    answers: batch.questions.map(({ id, choices }) => choices.length
      ? { questionId: id, choiceId: choices[index]!.id } : { questionId: id, text: 'On a phone' }),
  };
}

async function proposals(port: Assistant) {
  const { id } = await port.open('open', product);
  await port.send('send', id, 'The card cuts off the rate.');
  const first = await port.events(id, 0);
  const second = await port.events(id, first.cursor);
  await port.answer('answer', id, batchReply(second.events[0]!.question!));
  const images = await port.events(id, second.cursor);
  const idea = await port.events(id, images.cursor);
  const work = await port.events(id, idea.cursor);
  return { id, idea: idea.events[0]!.proposal!, request: work.events[0]!.proposal!, cursor: work.cursor };
}

it('resumes a single open conversation per subject, person and place', async () => {
  const { connect } = setup();
  const port = connect();
  const current = await port.open('one', area);
  expect(await connect().open('two', area)).toEqual(current);
  expect(await port.list()).toEqual([current]);
  expect(await connect('another').list()).toEqual([]);
  expect(await connect('another').open('three', area)).not.toEqual(current);
  expect(await connect('person', 'mobile').list()).toEqual([]);
  expect(await port.open('four', request)).toMatchObject({ subject: request });
  expect(await port.list()).toHaveLength(2);
});

it('refuses a Viewer, conceals private events and checks access again after an area is revoked', async () => {
  const { connect, revoke } = setup();
  const port = connect();
  const viewer = connect('person', 'visuals', false);
  const { id } = await port.open('one', area);
  await expect(viewer.open('two', area)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  await expect(viewer.list()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  await expect(viewer.send('three', id, 'Try this')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  await expect(viewer.events(id, 0)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  for (const other of [connect('another'), connect('person', 'mobile')]) {
    await expect(other.events(id, 0)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(other.send('four', id, 'Try this')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(other.close('five', id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  }
  revoke(area);
  expect(await port.list()).toEqual([]);
  await expect(port.events(id, 0)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(port.open('one', area)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

it('advances one turn per read, accepts only a current choice and delivers each sequence once', async () => {
  const { connect, changed } = setup();
  const port = connect();
  const { id } = await port.open('open', request);
  const welcome = await port.events(id, 0);
  await port.send('send', id, 'The annual rate is clipped.');
  await port.send('send', id, 'The annual rate is clipped.');
  await expect(port.send('send', id, 'Different')).rejects.toMatchObject({ code: 'INVALID' });
  expect((await port.list())[0]?.state).toBe('Thinking');
  const reply = await port.events(id, welcome.cursor);
  expect(reply.thread.state).toBe('Working');
  expect(reply.events.map(event => event.message?.author)).toEqual(['You', 'Agent']);
  expect(reply.events[1]?.message?.text).toMatch(/annual rate/);
  const question = await connect().events(id, reply.cursor);
  expect(question.thread.state).toBe('Waiting for you');
  const batch = question.events[0]!.question!;
  const choices = batch.questions[0]!.choices;
  expect(choices.length).toBeGreaterThan(1);
  expect((await port.events(id, question.cursor)).events).toEqual([]);
  const answer = batchReply(batch, 1);
  for (const malformed of [
    { ...answer, questionId: 'other' },
    { ...answer, answers: [answer.answers[0]!] },
    { ...answer, answers: [{ ...answer.answers[0]!, choiceId: 'other' }, answer.answers[1]!] },
  ]) await expect(port.answer('bad', id, malformed as Reply)).rejects.toMatchObject({ code: 'INVALID' });
  await expect(port.image(id, 'before')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await port.answer('answer', id, answer);
  await port.answer('answer', id, answer);
  await expect(port.answer('again', id, batchReply(batch))).rejects.toMatchObject({ code: 'INVALID' });
  const images = await connect().events(id, question.cursor);
  expect(images.events[0]?.answered).toEqual({ id: batch.id, complete: true, answers: answer.answers });
  expect(images.events[1]?.images).toEqual([{ fileId: 'before', label: 'Before' }, { fileId: 'after', label: 'After' }]);
  for (const { fileId: name } of images.events[1]!.images!) {
    const image = await port.image(id, name);
    expect(image.contentType).toBe('image/svg+xml');
    expect(new TextDecoder().decode(image.data)).toContain('4.25%');
    await expect(connect('another').image(id, name)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(connect('person', 'visuals', false).image(id, name)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  }
  await expect(port.image(id, 'unknown')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  const idea = await port.events(id, images.cursor);
  expect(idea.events[0]?.proposal).toMatchObject({ summary: 'Preview cards at phone width', status: 'pending', reason: expect.stringContaining('annual rate and fees') });
  const work = await port.events(id, idea.cursor);
  expect(work.events[0]?.proposal).toMatchObject({ summary: 'Show the full rate on narrow cards', status: 'pending', canUndo: false });
  expect(work.thread.state).toBe('Waiting for you');
  expect((await port.events(id, work.cursor)).events).toEqual([]);
  const history = (await connect().events(id, 0)).events;
  expect(changed).toEqual(history.map((_, index) => ({ id, sequence: index + 1 })));
  expect(history.map(turn => turn.sequence)).toEqual(changed.map(event => event.sequence));
});

it('accepts each change once and reverses a whole request after a fresh read', async () => {
  const { connect, created } = setup();
  const port = connect();
  const { id, idea, request } = await proposals(port);
  const latest = async (proposalId: string) => proposalsOf((await connect().events(id, 0)).events).get(proposalId)!;
  await expect(connect('another').accept('take', id, idea.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await port.accept('take', id, idea.id);
  await connect().accept('take', id, idea.id);
  expect(created.size).toBe(1);
  const saved = await latest(idea.id);
  expect(saved).toMatchObject({ status: 'accepted', canUndo: true });
  const createdId = [...created.keys()][0]!;
  expect(created.get(createdId)?.kind).toBe('Request');
  await expect(port.accept('take', id, request.id)).rejects.toMatchObject({ code: 'INVALID' });
  await expect(port.accept('take-again', id, idea.id)).rejects.toMatchObject({ code: 'INVALID' });
  await port.accept('accept', id, request.id);
  expect(await latest(request.id)).toMatchObject({ status: 'accepted', canUndo: true });
  expect(request.parts).toHaveLength(2);
  expect([...created.values()].find(item => item.parts?.length)?.parts).toEqual(request.parts);
  await connect().undo('reverse-request', id, request.id);
  await connect().undo('reverse-request', id, request.id);
  expect(await latest(request.id)).toMatchObject({ status: 'undone', canUndo: false });
  await expect(port.undo('refuse', id, request.id)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  await connect().undo('reverse', id, saved.id);
  await connect().undo('reverse', id, saved.id);
  expect(await latest(idea.id)).toMatchObject({ status: 'undone', canUndo: false });
  expect(created.has(createdId)).toBe(false);
  expect(created.size).toBe(0);
});

it('dismisses without an effect and leaves ended history read-only', async () => {
  const { connect, created } = setup();
  const port = connect();
  const { id, idea, request, cursor } = await proposals(port);
  await port.dismiss('pass', id, idea.id);
  await port.dismiss('pass', id, idea.id);
  await expect(port.dismiss('pass', id, request.id)).rejects.toMatchObject({ code: 'INVALID' });
  expect((await port.events(id, cursor)).events[0]?.decision?.outcome).toBe('dismissed');
  await expect(port.accept('take', id, idea.id)).rejects.toMatchObject({ code: 'INVALID' });
  expect(created.size).toBe(0);
  await port.close('end', id);
  const ended = await port.events(id, 0);
  expect(ended.thread.state).toBe('Ended');
  await expect(port.send('new', id, 'Again')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  await expect(port.accept('after', id, request.id)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  expect(await connect().events(id, 0)).toEqual(ended);
  expect((await port.open('next', product)).id).not.toBe(id);
});

it('explains the open limit and releases the slot on close', async () => {
  const port = setup().connect();
  const first = await port.open('product', product);
  await port.open('area', area);
  await expect(port.open('request', request)).rejects.toMatchObject({ code: 'LIMIT_REACHED', reason: expect.stringMatching(/close/i) });
  expect(await port.open('resume', product)).toEqual(first);
  await port.close('close', first.id);
  expect(await port.open('request', request)).toMatchObject({ subject: request });
});

it('rejects invalid inputs without advancing the script', async () => {
  const port = setup().connect();
  await expect(port.open('open', { kind: 'area', id: ' ' })).rejects.toMatchObject({ code: 'INVALID' });
  const { id } = await port.open('open', area);
  await expect(port.send('empty', id, ' ')).rejects.toMatchObject({ code: 'INVALID' });
  await expect(port.send('long', id, 'x'.repeat(4001))).rejects.toMatchObject({ code: 'INVALID' });
  await port.send('good', id, 'Help');
  for (const cursor of [-1, 0.5, Number.MAX_SAFE_INTEGER]) {
    await expect(port.events(id, cursor)).rejects.toMatchObject({ code: 'INVALID' });
  }
  expect((await port.events(id, 0)).thread.state).toBe('Working');
});

it('folds proposal updates by sequence and id across overlapping and out of order pages', () => {
  const proposal = { id: 'first', summary: 'Show the rate', reason: 'It is missing',
    status: 'pending' as const, canUndo: false };
  const page: Turn[] = [
    { sequence: 1, proposal },
    { sequence: 2, proposal: { ...proposal, id: 'second' } },
    { sequence: 3, decision: { id: 'first', outcome: 'accepted' } },
    { sequence: 4, undoable: 'first' },
    { sequence: 5, decision: { id: 'second', outcome: 'failed' } },
  ];
  const folded = proposalsOf([...page.slice(2), ...page.slice(0, 4)]);
  expect(folded.get('first')).toMatchObject({ status: 'accepted', canUndo: true });
  expect(folded.get('second')).toMatchObject({ status: 'failed', canUndo: false });
  expect(proposalsOf([...page, { sequence: 6, decision: { id: 'first', outcome: 'undone' } }]).get('first'))
    .toMatchObject({ status: 'undone', canUndo: false });
  expect(proposal.status).toBe('pending');
});

it('keeps the sample replay rule on opening and closing a thread', async () => {
  const port = setup().connect();
  const thread = await port.open('first', product);
  await expect(port.open('first', area)).rejects.toMatchObject({ code: 'INVALID' });
  await port.close('end', thread.id);
  await port.close('end', thread.id);
  expect(await port.open('first', product)).toEqual(thread);
});

it('reads ordered and parallel parts from site summaries and preserves unfamiliar text', () => {
  const lead = 'Create the request “Show the rate”';
  const summary = lead + ' · “Rate” · “Fees” · “Display” waits for “Rate”, “Fees”';
  expect(proposalSummary(summary)).toEqual({ summary: lead, parts: [
    { title: 'Rate', waitsFor: [] }, { title: 'Fees', waitsFor: [] },
    { title: 'Display', waitsFor: ['Rate', 'Fees'] },
  ] });
  for (const original of [lead, 'Change “Amount · Fee”', lead + ' · “Unknown” waits for missing']) {
    expect(proposalSummary(original)).toEqual({ summary: original });
  }
});
