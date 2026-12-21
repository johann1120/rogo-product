import { beforeEach, expect, it } from 'vitest';
import type { Assistant, Turn } from '@/domains/assistant/core/ports/assistant';
import { sampleFixture } from './sample-fixture';

const fixture = sampleFixture();
beforeEach(() => fixture.reset());
const { connect, op } = fixture;

async function drain(assistant: Assistant, id: string) {
  const events: Turn[] = [];
  for (let cursor = 0, round = 0; round < 20; round++) {
    const page = await assistant.events(id, cursor);
    events.push(...page.events);
    if (page.cursor === cursor && !page.events.length) break;
    cursor = page.cursor;
  }
  return events;
}

async function ask(role: 'owner' | 'requester', subject: { kind: 'request' | 'product'; id: string }, text: string) {
  const place = await connect(role);
  const thread = await place.assistant.start(subject);
  await place.assistant.send(op(), thread.id, text);
  const events = await drain(place.assistant, thread.id);
  return { ...place, thread, events, card: events.flatMap(turn => turn.proposal ?? []).at(-1) };
}

it('proposes a hold as a card, holds on accept and resumes on undo', async () => {
  const { assistant, controls, thread, card } = await ask('owner', { kind: 'request', id: 'RQ-150' }, '/hold');
  expect(card?.summary).toMatch(/^Put “.+” on hold$/);
  await assistant.accept(op(), thread.id, card!.id);
  expect((await controls.read('RQ-150')).held).not.toBeNull();
  const after = await drain(assistant, thread.id);
  expect(after.some(turn => turn.undoable === card!.id)).toBe(true);
  await assistant.undo(op(), thread.id, card!.id);
  expect((await controls.read('RQ-150')).held).toBeNull();
});

it('refuses a stale card and says why a control is not offered', async () => {
  const first = await ask('owner', { kind: 'request', id: 'RQ-150' }, '/cancel');
  expect(first.card?.summary).toContain('This cannot be undone');
  await first.controls.act(op(), 'RQ-150', 'hold', (await first.controls.read('RQ-150')).version);
  await expect(first.assistant.accept(op(), first.thread.id, first.card!.id)).rejects.toMatchObject({ code: 'INVALID', reason: 'stale_version' });
  const built = await ask('owner', { kind: 'request', id: 'RQ-142' }, '/cancel');
  expect(built.card).toBeUndefined();
  expect(built.events.at(-1)?.message?.text).toBe('The work is built; ask the delivery team.');
});

it('accepts and declines proposals by their title', async () => {
  const accepted = await ask('owner', { kind: 'product', id: 'visuals' }, '/accept compact card');
  expect(accepted.card?.summary).toBe('Accept Proposal “Rate missing on the compact card”');
  await accepted.assistant.accept(op(), accepted.thread.id, accepted.card!.id);
  const listed = await accepted.proposals.list();
  expect(listed.find(item => item.title === 'Rate missing on the compact card')).toMatchObject({ status: 'accepted' });
  const declined = await ask('owner', { kind: 'product', id: 'visuals' }, '/decline old sort');
  await declined.assistant.accept(op(), declined.thread.id, declined.card!.id);
  expect((await declined.proposals.list()).find(item => item.title === 'Remove the old sort code')).toMatchObject({ status: 'declined' });
});

it('gives a requester no owner cards', async () => {
  const { card } = await ask('requester', { kind: 'request', id: 'RQ-150' }, '/hold');
  expect(card?.summary ?? '').not.toMatch(/on hold/);
});
