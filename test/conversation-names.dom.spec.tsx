import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { current, earlier, files, history, pin, rename, respond, start, stop, upload } from '@/app/assistant-actions';
import { find, since, status } from '@/app/conversation-lookup';
import { ConversationProvider } from '@/domains/assistant/features/conversation/state';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { pageError, SiteError } from '@/shared/primitives/errors';

beforeEach(resetSample);
const key = 'visuals';
const actions = {
  current: current.bind(null, key), start: start.bind(null, key), earlier: earlier.bind(null, key), history: history.bind(null, key),
  respond: respond.bind(null, key), upload: upload.bind(null, key), files: files.bind(null, key), stop: stop.bind(null, key),
  rename: rename.bind(null, key), pin: pin.bind(null, key),
};
const lookup = { find: find.bind(null, key), status: status.bind(null, key), since: since.bind(null, key) };

function mount(overrides: Partial<typeof actions> = {}) {
  return render(<ConversationProvider actions={{ ...actions, ...overrides }} place={key} refresh={vi.fn()}>
    <ConversationPane layout={{ placement: 'Full', dock: { open: true, width: 400 } }} seen={[]} lookup={lookup} onLayout={vi.fn()} />
  </ConversationProvider>);
}

async function earlierThreads(names: string[]) {
  const { assistant } = await resolvePlace(key);
  const opened = await assistant.current();
  const ids: string[] = [];
  for (const name of names) {
    const thread = await assistant.start(opened.subject);
    ids.push(thread.id);
    await assistant.rename(thread.id, name);
  }
  await assistant.start(opened.subject);
  return ids;
}

const user = () => userEvent.setup();
const heading = () => screen.getByRole('heading', { level: 2 });
const more = async () => user().click(await screen.findByRole('button', { name: 'More' }));

it('names the conversation from its header, falls back to the subject when cleared, and pins it', async () => {
  mount();
  const { title } = await (await resolvePlace(key)).assistant.current();
  await waitFor(() => expect(heading().textContent).toBe(title));
  await more();
  await user().click(screen.getByRole('button', { name: 'Rename conversation' }));
  const box = screen.getByRole('textbox', { name: 'Conversation name' });
  expect(box).toBe(document.activeElement);
  await user().type(box, '  Fees on phones {Enter}');
  await waitFor(() => expect(heading().textContent).toBe('Fees on phones'));
  expect((await (await resolvePlace(key)).assistant.current()).name).toBe('Fees on phones');

  await more();
  await user().click(screen.getByRole('button', { name: 'Rename conversation' }));
  await user().type(screen.getByRole('textbox', { name: 'Conversation name' }), 'Ignored{Escape}');
  expect(heading().textContent).toBe('Fees on phones');

  await more();
  await user().click(screen.getByRole('button', { name: 'Pin conversation' }));
  await waitFor(() => expect(heading().textContent).toBe('Pinned: Fees on phones'));
  expect((await (await resolvePlace(key)).assistant.current()).pinned).toBe(true);
  await more();
  await user().click(screen.getByRole('button', { name: 'Unpin conversation' }));
  await waitFor(() => expect(heading().textContent).toBe('Fees on phones'));

  await more();
  await user().click(screen.getByRole('button', { name: 'Rename conversation' }));
  await user().clear(screen.getByRole('textbox', { name: 'Conversation name' }));
  await user().click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(heading().textContent).toBe(title));
  expect((await (await resolvePlace(key)).assistant.current()).name).toBeUndefined();
});

it('shows a refused rename in place and keeps the form open', async () => {
  mount({ rename: async () => ({ error: pageError(new SiteError('INVALID')) }) });
  await more();
  await user().click(await screen.findByRole('button', { name: 'Rename conversation' }));
  await user().type(screen.getByRole('textbox', { name: 'Conversation name' }), 'Fees{Enter}');
  expect((await screen.findByRole('alert')).textContent).toBe('Check the details and try again.');
  expect(screen.getByRole('textbox', { name: 'Conversation name' })).toBeTruthy();
});

it('searches earlier conversations, pins one above the rest once, renames and unpins it', async () => {
  const [fees, cards] = await earlierThreads(['Quarterly fees', 'Narrow cards']);
  mount();
  await user().click(await screen.findByRole('button', { name: 'Earlier' }));
  const sheet = within(await screen.findByRole('region', { name: 'Earlier conversations' }));
  const search = sheet.getByRole('searchbox', { name: 'Search earlier conversations' });
  expect(search).toBe(document.activeElement);
  await sheet.findByRole('button', { name: 'Quarterly fees' });
  expect(sheet.getByRole('button', { name: 'Narrow cards' })).toBeTruthy();
  expect(sheet.queryByRole('region', { name: 'Pinned' })).toBeNull();

  await user().type(search, 'QUARTERLY');
  await waitFor(() => expect(sheet.queryByRole('button', { name: 'Narrow cards' })).toBeNull());
  expect(sheet.getByRole('button', { name: 'Quarterly fees' })).toBeTruthy();
  await user().clear(search);
  await user().type(search, 'nothing like this');
  expect(await sheet.findByText('No conversation matches “nothing like this”.')).toBeTruthy();
  await user().clear(search);
  await sheet.findByRole('button', { name: 'Narrow cards' });

  await user().click(sheet.getByRole('button', { name: 'Pin “Narrow cards”' }));
  const pinned = within(await sheet.findByRole('region', { name: 'Pinned' }));
  expect(pinned.getByRole('button', { name: 'Narrow cards' })).toBeTruthy();
  expect(sheet.getAllByRole('button', { name: 'Narrow cards' })).toHaveLength(1);
  const recent = within(sheet.getByRole('region', { name: 'Recent' }));
  expect(recent.getByRole('button', { name: 'Quarterly fees' })).toBeTruthy();
  expect(document.activeElement).toBe(pinned.getByRole('button', { name: 'Unpin “Narrow cards”' }));
  expect((await (await resolvePlace(key)).assistant.history()).pinned.map(thread => thread.id)).toEqual([cards]);

  await user().click(recent.getByRole('button', { name: 'Rename “Quarterly fees”' }));
  const box = sheet.getByRole('textbox', { name: 'Name for “Quarterly fees”' });
  await user().clear(box);
  await user().type(box, 'Fees by quarter{Enter}');
  expect(await sheet.findByRole('button', { name: 'Fees by quarter' })).toBeTruthy();
  expect((await (await resolvePlace(key)).assistant.history()).threads.find(thread => thread.id === fees)?.name).toBe('Fees by quarter');

  await user().click(pinned.getByRole('button', { name: 'Unpin “Narrow cards”' }));
  await waitFor(() => expect(sheet.queryByRole('region', { name: 'Pinned' })).toBeNull());
  expect(sheet.getAllByRole('button', { name: 'Narrow cards' })).toHaveLength(1);
  expect(sheet.queryByRole('heading', { name: 'Recent' })).toBeNull();
});
