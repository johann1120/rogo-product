import { useEffect, useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { current, earlier, files, history, pin, rename, respond, start, stop, upload } from '@/app/assistant-actions';
import { find, since, status } from '@/app/conversation-lookup';
import { ConversationProvider, type Signal } from '@/domains/assistant/features/conversation/state';
import { ConversationPane, type PaneLayout } from '@/domains/assistant/features/conversation/pane';
import type { Seen } from '@/domains/assistant/core/services/viewing';
import type { Turn } from '@/domains/assistant/core/ports/assistant';

beforeEach(resetSample);
afterEach(() => vi.unstubAllGlobals());
const key = 'visuals';
const actions = {
  current: current.bind(null, key), start: start.bind(null, key), earlier: earlier.bind(null, key), history: history.bind(null, key),
  respond: respond.bind(null, key), upload: upload.bind(null, key), files: files.bind(null, key), stop: stop.bind(null, key),
  rename: rename.bind(null, key), pin: pin.bind(null, key),
};
const lookup = { find: find.bind(null, key), status: status.bind(null, key), since: since.bind(null, key) };
const docked: PaneLayout = { placement: 'Panels', dock: { open: true, width: 400 } };

function mount({ overrides = {}, layout = docked, seen = [] }: { overrides?: Partial<typeof actions>; layout?: PaneLayout; seen?: Seen[] } = {}) {
  const refresh = vi.fn();
  const onLayout = vi.fn();
  const commands = { ...actions, ...overrides };
  function Sample() {
    const [signal, setSignal] = useState<Signal>();
    const [placed, place] = useState(layout);
    useEffect(() => {
      let cursor = '0';
      const timer = setInterval(async () => {
        const page = await (await resolvePlace(key)).events.after(cursor);
        cursor = page.cursor;
        const sequences: Record<string, number> = {};
        for (const event of page.events) if (event.type === 'conversation.event') sequences[event.id] = event.sequence;
        if (Object.keys(sequences).length) setSignal({ sequences, reread: false });
      }, 50);
      return () => clearInterval(timer);
    }, []);
    return <ConversationProvider actions={commands} place={key} signal={signal} refresh={refresh}>
      <ConversationPane layout={placed} seen={seen} lookup={lookup} onLayout={next => {
        onLayout(next);
        place(next);
      }} />
    </ConversationProvider>;
  }
  const view = render(<Sample />);
  return { ...view, refresh, onLayout };
}

const user = () => userEvent.setup();
const click = async (name: string) => user().click(await screen.findByRole('button', { name }, { timeout: 3000 }));
async function say(text: string) {
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  await user().type(box, text);
  await click('Send');
}
async function answer(choice: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByLabelText(choice));
  await user.click(screen.getByText('Send answers'));
  expect(screen.queryByAltText('After')).toBeNull();
  await user.type(screen.getByLabelText('Where do you see the problem?'), 'On my phone');
  await user.click(screen.getByText('Send answers'));
}

async function exchange() {
  await say('Can you fit the rate?');
  expect(await screen.findByText(/cuts off the annual rate/)).toBeTruthy();
  await answer('Rate and fees');
  expect(await screen.findByAltText('After')).toBeTruthy();
  expect(screen.getByAltText('Before')).toBeTruthy();
  await screen.findByRole('region', { name: 'Show the full rate on narrow cards' }, { timeout: 3500 });
}

it('replays duplicate messages and accepts once, restores the one conversation and undoes the idea after reload', async () => {
  const view = mount({ overrides: { respond: async (...args) => {
    await actions.respond(...args);
    return actions.respond(...args);
  } } });
  await exchange();
  expect(screen.getAllByText('Can you fit the rate?')).toHaveLength(1);
  const idea = within(screen.getByRole('region', { name: 'Preview cards at phone width' }));
  expect(idea.getByText(/annual rate and fees/)).toBeTruthy();
  await user().click(idea.getByText('Accept'));
  await screen.findByText('Undo');
  expect(view.refresh).toHaveBeenCalledOnce();
  const { work } = await resolvePlace();
  expect((await work.list()).rows).toHaveLength(38);
  view.unmount();
  mount();
  expect(await screen.findByText('Can you fit the rate?')).toBeTruthy();
  await click('Undo');
  await screen.findByText('Undone');
  await click('Dismiss');
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Show the full rate on narrow cards' })).toBeNull());
  expect((await work.list()).rows).toHaveLength(37);
}, 12000);

it('resumes during a turn, previews the request order and undoes both parts together', async () => {
  const view = mount();
  await say('Narrow cards');
  await screen.findByText(/cuts off the annual rate/);
  view.unmount();
  mount();
  await answer('Just the rate');
  const card = within(await screen.findByRole('region', { name: 'Show the full rate on narrow cards' }, { timeout: 3500 }));
  expect(within(card.getByRole('list', { name: 'Request parts' })).getAllByRole('listitem')).toHaveLength(2);
  const { work } = await resolvePlace();
  const before = (await work.list()).rows.map(row => row.id);
  await user().click(card.getByText('Accept'));
  await screen.findByText('Accepted');
  await user().click(await card.findByText('Undo'));
  await card.findByText('Undone');
  expect((await work.list()).rows.map(row => row.id)).toEqual(before);
}, 12000);

it('says what the agent sees, sends it with the message, and leaves it out on request', async () => {
  const { rows } = await (await resolvePlace(key)).work.list();
  const row = rows[0]!;
  const sent: unknown[] = [];
  mount({ seen: [{ kind: 'request', id: row.id, label: row.title }], overrides: { respond: async (...args) => {
    sent.push(args[4]);
    return actions.respond(...args);
  } } });
  const line = await screen.findByText(/The agent sees/);
  expect(line.textContent).toContain('Request ' + row.title);
  await click('Leave out');
  expect(screen.getByText(/won’t see what’s open/)).toBeTruthy();
  await click('Include it');
  await say('What is left here?');
  expect(await screen.findByText('About Request ' + row.title)).toBeTruthy();
  expect(sent).toEqual([[{ kind: 'request', id: row.id }]]);
}, 12000);

it('sends nothing of what is open once it is left out', async () => {
  const sent: unknown[] = [];
  mount({ seen: [{ kind: 'area', id: 'cards', label: 'Cards' }], overrides: { respond: async (...args) => {
    sent.push(args[4]);
    return actions.respond(...args);
  } } });
  await click('Leave out');
  await say('Anything new?');
  await screen.findByText('Anything new?');
  expect(sent).toEqual([[]]);
  expect(screen.queryByText(/^About /)).toBeNull();
}, 12000);

it('adds files by picking, dropping and pasting, refuses what cannot be sent, and shows them on the message', async () => {
  const view = mount();
  await screen.findByLabelText('Message');
  const picker = view.container.querySelector<HTMLInputElement>('input[type=file]')!;
  fireEvent.change(picker, { target: { files: [new File(['a,b\r\n1,2\r\n'], 'numbers.csv', { type: 'text/csv' })] } });
  const chips = await screen.findByRole('list', { name: 'Files to send' });
  await within(chips).findByText('numbers.csv');
  const form = screen.getByRole('form', { name: 'Write to the agent' });
  fireEvent.drop(form, { dataTransfer: { files: [new File(['# Notes'], 'notes.md', { type: 'text/markdown' })], types: ['Files'] } });
  await within(chips).findByText('notes.md');
  fireEvent.paste(screen.getByLabelText('Message'), { clipboardData: { files: [new File(['<p>'], 'page.html', { type: 'text/html' })] } });
  expect((await screen.findByRole('alert')).textContent).toContain('page.html can’t be sent');
  await user().click(screen.getByRole('button', { name: 'Remove notes.md' }));
  expect(within(chips).queryByText('notes.md')).toBeNull();
  await say('Here are the numbers');
  const sent = await screen.findByRole('list', { name: 'Files sent' });
  expect(within(sent).getByRole('link', { name: 'numbers.csv' }).getAttribute('href')).toMatch(/\/visuals\/conversations\/.+\/.+\?download=1$/);
  expect(screen.queryByRole('list', { name: 'Files to send' })).toBeNull();
}, 12000);

it('shows an agent-made file as a card with a viewer, a download and the Files list', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('Request,Title\r\nRQ-1,"Rate, fees"\r\n')));
  mount();
  await say('Please export the requests');
  const card = within(await screen.findByRole('region', { name: 'Requests, version 1' }, { timeout: 3500 }));
  expect(card.getByRole('link', { name: 'Download' }).getAttribute('href')).toContain('?download=1');
  await user().click(card.getByRole('button', { name: 'View' }));
  const table = within(await card.findByRole('region', { name: 'Requests' }));
  expect(table.getByRole('columnheader', { name: 'Title' })).toBeTruthy();
  expect(table.getByRole('cell', { name: 'Rate, fees' })).toBeTruthy();
  await click('Files');
  const list = within(await screen.findByRole('region', { name: 'Files' }));
  const row = within(await list.findByRole('listitem', { name: 'Requests' }));
  expect(row.getByRole('link', { name: 'Download' }).getAttribute('download')).toBe('Requests.csv');
}, 12000);

it('shows a file the agent made as a PDF by its kind, with a download named for it and no viewer', async () => {
  mount();
  await say('Please export the requests as a PDF');
  const card = within(await screen.findByRole('region', { name: 'Requests, version 1' }, { timeout: 3500 }));
  expect(card.getByText(/PDF · Version 1/)).toBeTruthy();
  expect(card.queryByRole('button', { name: 'View' })).toBeNull();
  expect(card.getByRole('link', { name: 'Download' }).getAttribute('download')).toBe('Requests.pdf');
  await click('Files');
  const list = within(await screen.findByRole('region', { name: 'Files' }));
  const row = within(await list.findByRole('listitem', { name: 'Requests' }));
  expect(row.getByRole('link', { name: 'Download' }).getAttribute('download')).toBe('Requests.pdf');
  expect(list.getByText(/PDF · Version 1/)).toBeTruthy();
}, 12000);

it('offers the commands, finds and lists work in cards, and edits a proposal into a fresh draft', async () => {
  mount();
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  await user().type(box, '/');
  const commands = within(screen.getByRole('listbox', { name: 'Commands' }));
  expect(commands.getAllByRole('option').map(option => option.textContent?.split(' ')[0])).toEqual(['/new', '/find', '/status', '/area', '/edit']);
  await user().type(box, 'fi{Enter}');
  expect((box as HTMLTextAreaElement).value).toBe('/find ');
  await user().type(box, 'rate{Enter}');
  const found = within(await screen.findByRole('region', { name: 'Requests matching “rate”' }));
  expect(found.getAllByRole('link').length).toBeGreaterThan(0);
  await say('/status');
  expect(await screen.findByRole('region', { name: 'In flight and waiting on you' })).toBeTruthy();
  await say('/new Show fees beside the rate');
  const card = within(await screen.findByRole('region', { name: /Show fees beside the rate/ }, { timeout: 3500 }));
  await user().click(card.getByRole('button', { name: 'Edit' }));
  await waitFor(() => expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toMatch(/^\/edit Show fees beside the rate/));
}, 12000);

it('sends on Enter and starts a new line on Shift+Enter', async () => {
  mount();
  const box = await screen.findByLabelText('Message') as HTMLTextAreaElement;
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  await user().type(box, 'First line{Shift>}{Enter}{/Shift}second line');
  expect(box.value).toBe('First line\nsecond line');
  await user().type(box, '{Enter}');
  expect(await screen.findByText(/second line/)).toBeTruthy();
  await waitFor(() => expect(box.value).toBe(''));
});

it('shows a Thinking bubble in the messages while the agent answers', async () => {
  let release = () => {};
  mount({ overrides: { respond: async (...args) => {
    await new Promise<void>(done => { release = done; });
    return actions.respond(...args);
  } } });
  await say('Hello');
  const bubble = await screen.findByText('Thinking');
  expect(screen.getByRole('log', { name: 'Messages' }).contains(bubble)).toBe(true);
  release();
  await waitFor(() => expect(screen.queryByText('Thinking')).toBeNull());
});

it('renders a daily limit with its reset time', async () => {
  mount({ overrides: { respond: async () => ({ error: { code: 'LIMIT_REACHED', message: 'Daily limit', retryAt: '2026-12-16T00:00:00Z' } }) } });
  await say('Hello');
  expect((await screen.findByRole('alert')).textContent).toMatch(/Daily limit.*2026-12-16/);
});

it('collapses to a rail, comes back, and widens and narrows from its edge by keyboard', async () => {
  const { onLayout } = mount();
  const edge = await screen.findByRole('separator', { name: 'Resize conversation' });
  edge.focus();
  await user().keyboard('{ArrowLeft}{ArrowLeft}');
  expect(edge.getAttribute('aria-valuenow')).toBe('432');
  await user().keyboard('{ArrowRight}{Home}');
  expect(edge.getAttribute('aria-valuenow')).toBe('320');
  await user().keyboard('{End}');
  expect(edge.getAttribute('aria-valuenow')).toBe('960');
  await user().keyboard('{Enter}');
  expect(onLayout).toHaveBeenLastCalledWith({ placement: 'Panels', dock: { open: false, width: 960 } });
  await click('Show conversation');
  expect(await screen.findByRole('separator', { name: 'Resize conversation' })).toBeTruthy();
});

it('moves between the bar, full screen and the panel', async () => {
  const { onLayout } = mount({ layout: { placement: 'Bar', dock: docked.dock } });
  await say('Hello there');
  const log = document.querySelector<HTMLElement>('.conv-scroll')!;
  expect(log.hidden).toBe(true);
  await click('Show recent messages');
  expect(log.hidden).toBe(false);
  await click('Full screen');
  expect(onLayout).toHaveBeenLastCalledWith(expect.objectContaining({ placement: 'Full' }));
  await click('Exit full screen');
  expect(onLayout).toHaveBeenLastCalledWith({ placement: 'Panels', dock: { open: true, width: 400 } });
});

it('reads earlier conversations as read-only history with their subjects', async () => {
  const place = await resolvePlace(key);
  const thread = await place.assistant.current();
  mount({ overrides: { earlier: async () => ({ value: { threads: [{ ...thread, id: thread.id, title: 'Cards on phones', subject: { kind: 'area', id: 'cards' }, state: 'Ended' }], older: 'next', pinned: [] } }) } });
  await say('Earlier words');
  await click('Earlier');
  const sheet = within(await screen.findByRole('region', { name: 'Earlier conversations' }));
  expect(sheet.getByText('An area')).toBeTruthy();
  expect(sheet.getByRole('button', { name: 'Show older conversations' })).toBeTruthy();
  await user().click(sheet.getByRole('button', { name: 'Cards on phones' }));
  expect(await screen.findByText(/an earlier conversation/)).toBeTruthy();
  expect(screen.queryByLabelText('Message')).toBeNull();
  await click('Back to the conversation');
  expect(await screen.findByText('Earlier words')).toBeTruthy();
});

it('shows a recent window with day dividers, earlier messages on demand and the summarised marker', async () => {
  const at = (day: number, index: number) => new Date(2026, 11, day, 9, index).toISOString();
  const events: Turn[] = Array.from({ length: 50 }, (_, index) => ({
    sequence: index + 1, at: at(index < 25 ? 15 : 16, index), message: { author: index % 2 ? 'Agent' : 'You', text: 'Message ' + (index + 1) },
  }));
  events[45] = { ...events[45]!, summarised: { upTo: 40, at: at(16, 45) } };
  const thread = { id: 'long', title: 'Conversation', pinned: false, subject: { kind: 'product' as const, id: key }, state: 'Waiting for you' as const };
  mount({ overrides: {
    current: async () => ({ value: thread }),
    history: async () => ({ value: { thread, events, cursor: 50 } }),
  } });
  expect(await screen.findByText('Message 50')).toBeTruthy();
  expect(screen.queryByText('Message 10')).toBeNull();
  expect(screen.getByText(/summarised for the agent/)).toBeTruthy();
  await click('Show earlier messages');
  expect(screen.getByText('Message 1')).toBeTruthy();
  expect(screen.getAllByRole('separator').filter(item => item.classList.contains('day'))).toHaveLength(2);
  await act(async () => undefined);
});
