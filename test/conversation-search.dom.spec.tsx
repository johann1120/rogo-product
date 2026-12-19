import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Thread, Turn } from '@/domains/assistant/core/ports/assistant';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { ConversationProvider, type ConversationActions } from '@/domains/assistant/features/conversation/state';

class FakeHighlight {
  ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}
const registry = new Map<string, FakeHighlight>();

beforeEach(() => {
  registry.clear();
  vi.stubGlobal('CSS', { highlights: registry });
  vi.stubGlobal('Highlight', FakeHighlight);
});
afterEach(() => vi.unstubAllGlobals());

const thread: Thread = { id: 'c-1', subject: { kind: 'product', id: 'p-1' }, title: 'Visuals', pinned: false, state: 'Waiting for you' };
const old: Thread = { id: 'c-old', subject: { kind: 'request', id: 'RQ-128' }, title: 'Fees', pinned: false, state: 'Ended' };
const filler: Turn[] = Array.from({ length: 50 }, (_, index) => ({ sequence: index + 2, message: { author: 'Agent' as const, text: 'Filler ' + index } }));
const events: Turn[] = [
  { sequence: 1, message: { author: 'You', text: 'The annual Rate is cut off.' } },
  ...filler,
  { sequence: 52, message: { author: 'Agent', text: 'Keep the **rate** on its own line.' } },
  { sequence: 53, question: { id: 'q', questions: [{ id: 'w', text: 'Which rate should show?', choices: [] }] } },
  { sequence: 54, answered: { id: 'q', complete: true, answers: [{ questionId: 'w', text: 'The annual one' }] } },
];
const earlier: Turn[] = [{ sequence: 1, message: { author: 'You', text: 'What do the fees cover?' } }];

function mount() {
  const actions: ConversationActions = {
    current: async () => ({ value: thread }),
    start: async () => ({ value: thread }),
    earlier: async () => ({ value: { threads: [old], older: null, pinned: [] } }),
    history: async id => ({ value: id === old.id ? { thread: old, events: earlier, cursor: 1 } : { thread, events, cursor: 54 } }),
    respond: vi.fn(), stop: vi.fn(), rename: vi.fn(), pin: vi.fn(), upload: vi.fn(), files: vi.fn(),
  };
  render(<ConversationProvider actions={actions} place="visuals" refresh={vi.fn()}>
    <ConversationPane layout={{ placement: 'Full', dock: { open: true, width: 400 } }} seen={[]} onLayout={vi.fn()}
      lookup={{ find: async () => ({ value: [] }), status: async () => ({ value: [] }), since: async () => ({ value: { changed: [], waiting: [] } }) }} />
  </ConversationProvider>);
}

const current = () => registry.get('conv-match-current')?.ranges.map(range => range.startContainer.parentElement?.closest('[data-search]')?.textContent);
const count = () => within(screen.getByRole('search', { name: 'Search the conversation' })).getByRole('status').textContent;

it('opens with Ctrl+F in the pane and steps through every match of the whole conversation', async () => {
  mount();
  await screen.findByText('Filler 49');
  expect(screen.queryByText('The annual Rate is cut off.')).toBeNull();
  fireEvent.keyDown(screen.getByRole('log', { name: 'Messages' }), { key: 'f', ctrlKey: true });
  const input = await screen.findByRole('searchbox', { name: 'Find in the conversation' });
  expect(document.activeElement).toBe(input);
  await userEvent.type(input, 'rate');
  await waitFor(() => expect(count()).toBe('1 of 3'));
  expect(registry.get('conv-match')?.ranges.map(range => range.toString())).toEqual(['Rate', 'rate', 'rate']);
  expect(current()).toEqual(['You: The annual Rate is cut off.']);
  await userEvent.keyboard('{Enter}');
  expect(count()).toBe('2 of 3');
  expect(current()).toEqual(['Agent: Keep the rate on its own line.']);
  await userEvent.keyboard('{Enter}');
  expect(current()).toEqual(['Which rate should show?']);
  await userEvent.keyboard('{Enter}');
  expect(count()).toBe('1 of 3');
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
  expect(count()).toBe('3 of 3');
  await userEvent.clear(input);
  await userEvent.type(input, 'zebra');
  await waitFor(() => expect(count()).toBe('No matches'));
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('search')).toBeNull();
  expect(registry.size).toBe(0);
});

it('opens from the header menu and searches an earlier conversation being read', async () => {
  mount();
  await screen.findByText('Filler 49');
  await userEvent.click(screen.getByRole('button', { name: 'Earlier' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Fees' }));
  await screen.findByText(/an earlier conversation/);
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  await userEvent.click(screen.getByRole('button', { name: 'Find in this conversation' }));
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Find in the conversation' }), 'fees');
  await waitFor(() => expect(count()).toBe('1 of 1'));
  expect(current()).toEqual(['You: What do the fees cover?']);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Close search' })));
  expect(screen.queryByRole('search')).toBeNull();
});
