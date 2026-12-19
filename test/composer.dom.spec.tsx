import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { Priority, Thread, Turn } from '@/domains/assistant/core/ports/assistant';
import { Composer } from '@/domains/assistant/features/conversation/composer';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { ConversationProvider, type ConversationActions, type Signal } from '@/domains/assistant/features/conversation/state';
import type { Result } from '@/shared/primitives/errors';

afterEach(() => vi.restoreAllMocks());

type Sent = { op: string; text: string; priority?: Priority };
type Failure = { code: 'INVALID' | 'UNAVAILABLE'; deliver?: boolean };

function refusal(code: Failure['code'], message: string): Result<void> {
  return { error: { code, message, retryAt: undefined } };
}

function fakeCore(initial: Thread['state'] = 'Working') {
  const thread: Thread = { id: 'c-1', subject: { kind: 'product', id: 'p-1' }, title: 'Visuals', pinned: false, state: initial };
  const events: Turn[] = [{ sequence: 1, message: { author: 'You', text: 'Make the rate fit' } }];
  const sent: Sent[] = [];
  const digests = new Map<string, string>();
  const failures: Failure[] = [];
  let release: () => void = () => undefined;
  const respond = vi.fn<ConversationActions['respond']>(async (op, _id, _command, value, viewing, fileIds, priority) => {
    const text = value as string;
    const digest = JSON.stringify([text, viewing, fileIds, priority ?? null]);
    const failure = failures.shift();
    if (failure && !failure.deliver) return refusal(failure.code, failure.code === 'INVALID' ? 'Check the details and try again.' : 'Not up to date');
    const prior = digests.get(op);
    if (prior !== undefined && prior !== digest) return refusal('INVALID', 'Check the details and try again.');
    if (prior === undefined) {
      digests.set(op, digest);
      sent.push({ op, text, ...(priority && { priority }) });
      events.push({ sequence: events.length + 1, message: { author: 'You', text } });
      thread.state = 'Thinking';
    }
    if (failure) return refusal(failure.code, 'Not up to date');
    return { value: undefined };
  });
  const stop = vi.fn<ConversationActions['stop']>(async () => {
    await new Promise<void>(done => { release = done; });
    thread.state = 'Waiting for you';
    events.push({ sequence: events.length + 1, notice: 'Stopped' });
    return { value: undefined };
  });
  const actions: ConversationActions = {
    current: async () => ({ value: { ...thread } }),
    start: async () => ({ value: { ...thread, id: 'c-2' } }),
    earlier: async () => ({ value: { threads: [], older: null, pinned: [] } }),
    history: async () => ({ value: { thread: { ...thread }, events: [...events], cursor: events.length } }),
    respond, stop,
    upload: vi.fn(), rename: vi.fn(), pin: vi.fn(),
    files: async () => ({ value: [] }),
  };
  return {
    thread, events, sent, failures, actions, respond, stop,
    release: () => release(),
    finish() {
      thread.state = 'Waiting for you';
      events.push({ sequence: events.length + 1, message: { author: 'Agent', text: 'Done with that.' } });
    },
  };
}

let poke: () => void = () => undefined;

function mount(core: ReturnType<typeof fakeCore>, pane = false) {
  function Host() {
    const [signal, setSignal] = useState<Signal>();
    poke = () => setSignal({ sequences: {}, reread: true });
    return <ConversationProvider actions={core.actions} place="visuals" signal={signal} refresh={vi.fn()}>
      {pane
        ? <ConversationPane layout={{ placement: 'Full', dock: { open: true, width: 400 } }} seen={[]} onLayout={vi.fn()}
            lookup={{ find: async () => ({ value: [] }), status: async () => ({ value: [] }), since: async () => ({ value: { changed: [], waiting: [] } }) }} />
        : <Composer seen={[]} local={vi.fn()} />}
    </ConversationProvider>;
  }
  return render(<Host />);
}

async function box() {
  const message = await screen.findByLabelText<HTMLTextAreaElement>('Message');
  await waitFor(() => expect(message.disabled).toBe(false));
  return message;
}

async function settle(core: ReturnType<typeof fakeCore>) {
  core.finish();
  await act(async () => poke());
}

async function queue(text: string) {
  const message = await box();
  fireEvent.change(message, { target: { value: text } });
  fireEvent.keyDown(message, { key: 'Enter', altKey: true });
  await screen.findByRole('listitem', { name: text });
}

it('steers the running turn with Enter and offers Stop in place of Send', async () => {
  const core = fakeCore();
  mount(core);
  const message = await box();
  expect(message.placeholder).toMatch(/Alt\+Enter queues/);
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  await userEvent.type(message, 'Only the rate{Enter}');
  await waitFor(() => expect(core.sent).toEqual([{ op: expect.any(String), text: 'Only the rate', priority: 'now' }]));
  await waitFor(() => expect(message.value).toBe(''));
});

it('sends without a priority when the agent waits', async () => {
  const core = fakeCore('Waiting for you');
  mount(core);
  await userEvent.type(await box(), 'Hello{Enter}');
  await waitFor(() => expect(core.sent).toEqual([{ op: expect.any(String), text: 'Hello' }]));
});

it('queues, edits, removes and sends a queued message now', async () => {
  const core = fakeCore();
  mount(core);
  await queue('Then the fees');
  const message = await box();
  expect(message.value).toBe('');
  await userEvent.click(within(screen.getByRole('listitem', { name: 'Then the fees' })).getByRole('button', { name: 'Edit' }));
  expect(screen.queryByRole('region', { name: 'Queued messages' })).toBeNull();
  expect(message.value).toBe('Then the fees');
  fireEvent.keyDown(message, { key: 'Enter', altKey: true });
  await queue('Drop this one');
  await userEvent.click(within(screen.getByRole('listitem', { name: 'Drop this one' })).getByRole('button', { name: 'Remove' }));
  expect(screen.queryByRole('listitem', { name: 'Drop this one' })).toBeNull();
  await userEvent.click(within(screen.getByRole('listitem', { name: 'Then the fees' })).getByRole('button', { name: 'Send now' }));
  await waitFor(() => expect(core.sent).toEqual([{ op: expect.any(String), text: 'Then the fees', priority: 'now' }]));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Queued messages' })).toBeNull());
  expect(core.respond).toHaveBeenCalledTimes(1);
});

it('flushes queued messages one per wait, in order, and leaves the draft alone', async () => {
  const core = fakeCore();
  mount(core);
  await queue('First');
  await queue('Second');
  const message = await box();
  fireEvent.change(message, { target: { value: 'Something unrelated' } });
  await settle(core);
  await waitFor(() => expect(core.sent.map(item => [item.text, item.priority])).toEqual([['First', 'next']]));
  expect(screen.getByRole('listitem', { name: 'Second' })).toBeTruthy();
  await settle(core);
  await waitFor(() => expect(core.sent.map(item => [item.text, item.priority])).toEqual([['First', 'next'], ['Second', 'next']]));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Queued messages' })).toBeNull());
  expect(message.value).toBe('Something unrelated');
  expect(new Set(core.sent.map(item => item.op)).size).toBe(2);
});

it('keeps a refused message queued with its id', async () => {
  const core = fakeCore();
  mount(core);
  await queue('Too long a story');
  core.failures.push({ code: 'INVALID' });
  await settle(core);
  const chip = await screen.findByRole('listitem', { name: 'Too long a story' });
  expect((await within(chip).findByRole('alert')).textContent).toBe('Check the details and try again.');
  const first = core.respond.mock.calls[0]![0];
  await userEvent.click(within(chip).getByRole('button', { name: 'Send now' }));
  await waitFor(() => expect(core.sent).toEqual([{ op: first, text: 'Too long a story', priority: 'now' }]));
});

it('resends the same payload when the reply was lost, with no duplicate', async () => {
  const core = fakeCore();
  mount(core);
  await queue('Lost on the way');
  core.failures.push({ code: 'UNAVAILABLE', deliver: true });
  await settle(core);
  const chip = await screen.findByRole('listitem', { name: 'Lost on the way' });
  await within(chip).findByText('Not sure this was sent.');
  expect(within(chip).queryByRole('button', { name: 'Edit' })).toBeNull();
  expect(within(chip).queryByRole('button', { name: 'Send now' })).toBeNull();
  await userEvent.click(within(chip).getByRole('button', { name: 'Send again' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Queued messages' })).toBeNull());
  const calls = core.respond.mock.calls.map(([op, , , text, , , priority]) => [op, text, priority]);
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
  expect(calls[0]![2]).toBe('next');
  expect(core.sent).toHaveLength(1);
});

it('asks before a new conversation or leaving the page drops queued messages', async () => {
  const core = fakeCore();
  mount(core, true);
  await queue('Keep me');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  core.thread.state = 'Waiting for you';
  core.failures.push({ code: 'INVALID' });
  await act(async () => poke());
  await within(await screen.findByRole('listitem', { name: 'Keep me' })).findByRole('alert');
  await userEvent.click(screen.getByRole('button', { name: 'New conversation' }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.getByRole('listitem', { name: 'Keep me' })).toBeTruthy();
  const leaving = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
});

it('stops the agent, disabled while the stop runs, then offers Send again', async () => {
  const core = fakeCore();
  mount(core, true);
  await box();
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Stop' });
  await userEvent.click(button);
  expect(core.stop).toHaveBeenCalledWith('c-1');
  await waitFor(() => expect(button.disabled).toBe(true));
  await act(async () => core.release());
  expect(await screen.findByText('Stopped')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull());
  expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  expect(core.stop).toHaveBeenCalledTimes(1);
});
