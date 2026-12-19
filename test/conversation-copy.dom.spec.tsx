import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Thread, Turn } from '@/domains/assistant/core/ports/assistant';
import { transcriptMarkdown } from '@/domains/assistant/core/services/transcript-markdown';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { RichText } from '@/domains/assistant/features/conversation/rich-text';
import { ConversationProvider, type ConversationActions } from '@/domains/assistant/features/conversation/state';
import { renderList } from './list-fixture';
import { renderRequest } from './request-fixture';

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

const thread: Thread = { id: 'c-1', subject: { kind: 'product', id: 'p-1' }, title: 'Narrow cards', pinned: false, state: 'Waiting for you' };
const events: Turn[] = [
  { sequence: 1, at: '2026-12-15T09:10:00Z', message: { author: 'You', text: 'The rate is cut off.' } },
  { sequence: 2, at: '2026-12-15T09:11:00Z', message: { author: 'Agent', text: 'It wraps under **the fee**.' } },
  { sequence: 3, at: '2026-12-15T09:12:00Z', mockup: { fileId: 'm-1', title: 'Full rate on narrow cards' } },
];

function mount() {
  const history = vi.fn<ConversationActions['history']>(async () => ({ value: { thread, events, cursor: 3 } }));
  const actions: ConversationActions = {
    current: async () => ({ value: thread }),
    start: async () => ({ value: thread }),
    earlier: async () => ({ value: { threads: [], older: null, pinned: [] } }),
    history, respond: vi.fn(), stop: vi.fn(), rename: vi.fn(), pin: vi.fn(), upload: vi.fn(), files: vi.fn(),
  };
  vi.stubGlobal('fetch', async () => new Response('<!doctype html><p>Card</p>'));
  render(<ConversationProvider actions={actions} place="visuals" refresh={vi.fn()}>
    <ConversationPane layout={{ placement: 'Full', dock: { open: true, width: 400 } }} seen={[]} onLayout={vi.fn()}
      lookup={{ find: async () => ({ value: [] }), status: async () => ({ value: [] }), since: async () => ({ value: { changed: [], waiting: [] } }) }} />
  </ConversationProvider>);
  return { history };
}

it('copies the whole conversation as Markdown, read again from its first page', async () => {
  const { history } = mount();
  await screen.findByText('The rate is cut off.');
  history.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy conversation' })));
  expect(screen.queryByRole('button', { name: 'Copy conversation' })).toBeNull();
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(transcriptMarkdown('Narrow cards', events)));
  expect(history).toHaveBeenCalledWith('c-1', 0);
  expect(writeText.mock.calls[0]![0]).toContain('Mockup: Full rate on narrow cards');
  expect(await screen.findByText('Copied')).toBeTruthy();
});

it('says so when the browser refuses the clipboard', async () => {
  writeText.mockRejectedValue(new Error('denied'));
  mount();
  await screen.findByText('The rate is cut off.');
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy conversation' })));
  expect(await screen.findByText('Couldn’t copy. The browser didn’t allow it.')).toBeTruthy();
});

it('copies one answer as its Markdown source', async () => {
  mount();
  const answer = (await screen.findByText('the fee')).closest('.message')! as HTMLElement;
  await act(async () => fireEvent.click(within(answer).getByRole('button', { name: 'Copy answer' })));
  expect(writeText).toHaveBeenCalledWith('It wraps under **the fee**.');
  expect(screen.getAllByRole('button', { name: 'Copy answer' })).toHaveLength(1);
});

it('copies the absolute link of a request from its page and from its row', async () => {
  const page = await renderRequest('RQ-141');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy link to this request' })));
  expect(writeText).toHaveBeenLastCalledWith(window.location.origin + '/visuals/work/RQ-141');
  page.unmount();
  await renderList();
  const row = screen.getByRole('link', { name: 'Show the account fee on the card' }).closest('tr')!;
  await act(async () => fireEvent.click(within(row).getByRole('button', { name: 'Copy link to Show the account fee on the card' })));
  expect(writeText).toHaveBeenLastCalledWith(window.location.origin + '/visuals/work/RQ-141');
});

it('offers a copy beside a link to one of the site’s own requests only', async () => {
  const own = window.location.origin + '/visuals/work/RQ-128';
  render(<RichText text={'See [the card](' + own + '), [new](' + window.location.origin + '/visuals/work/new), [elsewhere](https://example.com/visuals/work/RQ-1) and [bad](javascript:alert(1))'} />);
  const buttons = screen.getAllByRole('button', { name: 'Copy link' });
  expect(buttons).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'the card' }).nextElementSibling?.contains(buttons[0]!)).toBe(true);
  expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
  await act(async () => fireEvent.click(buttons[0]!));
  expect(writeText).toHaveBeenCalledWith(own);
});
