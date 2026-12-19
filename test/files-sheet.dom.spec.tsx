import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { ConversationFile, Thread } from '@/domains/assistant/core/ports/assistant';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { ConversationProvider, type ConversationActions } from '@/domains/assistant/features/conversation/state';

afterEach(() => vi.unstubAllGlobals());

const current: Thread = { id: 'c-1', subject: { kind: 'product', id: 'p-1' }, title: 'Visuals', pinned: false, state: 'Waiting for you' };
const old: Thread = { id: 'c-old', subject: { kind: 'request', id: 'RQ-128' }, title: 'Narrow cards', pinned: false, state: 'Ended' };

const listed: ConversationFile[] = [
  { kind: 'document', id: 'd-2', key: 'k', name: 'Requests', format: 'csv', version: 2, bytes: 2048, from: 'agent', at: '2026-12-15T10:05:00Z',
    versions: [{ id: 'd-1', version: 1, bytes: 1024, at: '2026-12-15T10:00:00Z' }] },
  { kind: 'mockup', id: 'm-1', name: 'Card.html', title: 'Full rate on narrow cards', bytes: 900, from: 'agent', at: '2026-12-15T09:50:00Z' },
  { kind: 'image', id: 'i-1', name: 'card.png', label: 'Card on a phone', bytes: 300, from: 'agent', at: '2026-12-15T09:40:00Z' },
  { kind: 'upload', id: 'u-1', name: 'notes.md', contentType: 'text/markdown', bytes: 7, from: 'person', at: '2026-12-15T09:30:00Z' },
];

function mount(files: ConversationActions['files']) {
  const actions: ConversationActions = {
    current: async () => ({ value: current }),
    start: async () => ({ value: current }),
    earlier: async () => ({ value: { threads: [old], older: null, pinned: [] } }),
    history: async id => ({ value: { thread: id === old.id ? old : current, events: [], cursor: 0 } }),
    respond: vi.fn(),
    stop: vi.fn(), rename: vi.fn(), pin: vi.fn(),
    upload: vi.fn(),
    files,
  };
  return render(<ConversationProvider actions={actions} place="visuals" refresh={vi.fn()}>
    <ConversationPane layout={{ placement: 'Full', dock: { open: true, width: 400 } }} seen={[]} onLayout={vi.fn()}
      lookup={{ find: async () => ({ value: [] }), status: async () => ({ value: [] }), since: async () => ({ value: { changed: [], waiting: [] } }) }} />
  </ConversationProvider>);
}

it('groups what the person added and what the conversation made, each opened and downloaded from its thread', async () => {
  vi.stubGlobal('fetch', async () => new Response('<!doctype html><html><body><p>Card</p></body></html>'));
  const files = vi.fn<ConversationActions['files']>(async id => ({ value: id === current.id ? listed : [] }));
  mount(files);
  await userEvent.click(await screen.findByRole('button', { name: 'Files' }));
  const sheet = await screen.findByRole('region', { name: 'Files' });
  expect(files).toHaveBeenCalledWith('c-1');
  const added = await within(sheet).findByRole('region', { name: 'You added' });
  const made = within(sheet).getByRole('region', { name: 'Made in this conversation' });
  expect(within(added).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual(['notes.md']);
  expect(within(made).getAllByRole('listitem').filter(item => item.parentElement?.parentElement === made).map(item => item.getAttribute('aria-label')))
    .toEqual(['Requests', 'Full rate on narrow cards', 'Card on a phone']);
  const note = within(added).getByRole('listitem', { name: 'notes.md' });
  expect(within(note).getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/visuals/conversations/c-1/u-1');
  expect(within(note).getByRole('link', { name: 'Download' }).getAttribute('href')).toBe('/visuals/conversations/c-1/u-1?download=1');
  const document = within(made).getByRole('listitem', { name: 'Requests' });
  expect(within(document).getByText(/CSV table · Version 2 · 2 KB/)).toBeTruthy();
  expect(within(document).getByRole('link', { name: 'Version 1' }).getAttribute('href')).toBe('/visuals/conversations/c-1/d-1?download=1');
  const image = within(made).getByRole('listitem', { name: 'Card on a phone' });
  await userEvent.click(within(image).getByRole('button', { name: 'Show' }));
  expect(within(image).getByRole('img', { name: 'Card on a phone' }).getAttribute('src')).toBe('/visuals/conversations/c-1/i-1');
  const mockup = within(made).getByRole('listitem', { name: 'Full rate on narrow cards' });
  await userEvent.click(within(mockup).getByRole('button', { name: 'Show' }));
  const frame = await within(mockup).findByTitle('Full rate on narrow cards');
  expect(frame.getAttribute('sandbox')).toBe('');
  await userEvent.click(within(mockup).getByRole('button', { name: 'Hide' }));
  expect(within(mockup).queryByTitle('Full rate on narrow cards')).toBeNull();
});

it('opens the files of an earlier conversation from the history, linked to that conversation', async () => {
  const files = vi.fn<ConversationActions['files']>(async id => ({ value: id === old.id ? listed.slice(3) : [] }));
  mount(files);
  await userEvent.click(await screen.findByRole('button', { name: 'Earlier' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Files in Narrow cards' }));
  const sheet = await screen.findByRole('region', { name: 'Files in “Narrow cards”' });
  expect(files).toHaveBeenLastCalledWith('c-old');
  const note = await within(sheet).findByRole('listitem', { name: 'notes.md' });
  expect(within(note).getByRole('link', { name: 'Download' }).getAttribute('href')).toBe('/visuals/conversations/c-old/u-1?download=1');
  expect(within(sheet).queryByRole('region', { name: 'Made in this conversation' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Files' }));
  await userEvent.click(screen.getByRole('button', { name: 'Files' }));
  const own = await screen.findByRole('region', { name: 'Files' });
  await within(own).findByText('No files in this conversation yet.');
  expect(files).toHaveBeenLastCalledWith('c-1');
});

it('says when the files could not be listed', async () => {
  mount(async () => ({ error: { code: 'UNAVAILABLE', message: 'Not up to date', retryAt: undefined } }));
  await userEvent.click(await screen.findByRole('button', { name: 'Files' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Couldn’t list the files.'));
});
