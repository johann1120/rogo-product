import { useEffect, useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { conversations, history, openThread, respond } from '@/app/assistant-actions';
import { Panel, type Signal } from '@/domains/assistant/features/panel';
import { AreaTalk, Talk } from '@/domains/assistant/features/talk';

beforeEach(resetSample);
const key = 'visuals';
const actions = { list: conversations.bind(null, key), history: history.bind(null, key),
  open: openThread.bind(null, key), respond: respond.bind(null, key) };

function mount(overrides: Partial<typeof actions> = {}) {
  const refresh = vi.fn();
  const commands = { ...actions, ...overrides };
  function Sample() {
    const [signal, setSignal] = useState<Signal>();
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
    return <Panel actions={commands} place={key} signal={signal} refresh={refresh}>
    <Talk subject={{ kind: 'product', id: key }}>Ask</Talk>
    <Talk subject={{ kind: 'request', id: 'RQ-128' }}>Discuss</Talk>
    <AreaTalk areas={[{ id: 'cards', name: 'Cards' }]} />
    </Panel>;
  }
  const view = render(<Sample />);
  return { ...view, refresh };
}

const user = () => userEvent.setup();
const click = async (name: string) => user().click(await screen.findByRole('button', { name }, { timeout: 3000 }));
async function answer(choice: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByLabelText(choice));
  await user.click(screen.getByText('Send answers'));
  expect(screen.queryByAltText('After')).toBeNull();
  await user.type(screen.getByLabelText('Where do you see the problem?'), 'On my phone');
  await user.click(screen.getByText('Send answers'));
}

async function exchange() {
  await click('Ask');
  await user().type(await screen.findByLabelText('Message'), 'Can you fit the rate?');
  await click('Send');
  expect(await screen.findByText(/cuts off the annual rate/)).toBeTruthy();
  await answer('Rate and fees');
  expect(await screen.findByAltText('After')).toBeTruthy();
  expect(screen.getByAltText('Before')).toBeTruthy();
  await screen.findByRole('region', { name: 'Show the full rate on narrow cards' }, { timeout: 3500 });
}

it('replays duplicate messages and accepts once, restores the history and undoes the idea after reload', async () => {
  const view = mount({ respond: async (...args) => {
    await actions.respond(...args);
    return actions.respond(...args);
  } });
  await exchange();
  expect(screen.getAllByText('Can you fit the rate?')).toHaveLength(1);
  const idea = within(screen.getByRole('region', { name: 'Preview cards at phone width' }));
  expect(idea.getByText(/annual rate and fees/)).toBeTruthy();
  expect(idea.getByText('Narrow cards are hard to check.')).toBeTruthy();
  expect(idea.getByText('You can check a phone preview.')).toBeTruthy();
  await user().click(idea.getByText('Accept'));
  await screen.findByText('Undo');
  expect(view.refresh).toHaveBeenCalledOnce();
  const { work } = await resolvePlace();
  const rows = (await work.list()).rows;
  expect(rows).toHaveLength(37);
  expect((await work.request(rows[0]!.id)).files).toHaveLength(2);
  view.unmount();
  mount();
  await click('Ask');
  await click('Undo');
  await screen.findByText('Undone');
  await click('Dismiss');
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Show the full rate on narrow cards' })).toBeNull());
  expect((await work.list()).rows).toHaveLength(36);
}, 10000);

it('resumes during a turn and accepts a request with no undo', async () => {
  const view = mount();
  await click('Ask');
  await user().type(await screen.findByLabelText('Message'), 'Narrow cards');
  await click('Send');
  await screen.findByText(/cuts off the annual rate/);
  view.unmount();
  mount();
  await click('Ask');
  await answer('Just the rate');
  const card = within(await screen.findByRole('region', { name: 'Show the full rate on narrow cards' }, { timeout: 3500 }));
  await user().click(card.getByText('Accept'));
  await screen.findByText('Accepted');
  expect(card.queryByText('Undo')).toBeNull();
  expect((await (await resolvePlace()).work.list()).rows[0]?.kind).toBe('Request');
}, 10000);

it('opens from an area, resumes a private conversation, frees a slot and leaves an ended one read-only', async () => {
  mount();
  await click('Ask about an area');
  await click('Cards');
  await screen.findByLabelText('Message');
  const first = screen.getByRole<HTMLSelectElement>('combobox').value;
  await click('Discuss');
  await waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox').value).not.toBe(first));
  await click('Ask');
  expect((await screen.findByRole('alert')).textContent).toContain('Close one');
  await user().selectOptions(screen.getByRole('combobox'), first);
  await click('End conversation');
  await screen.findByText('Ended');
  expect(screen.queryByLabelText('Message')).toBeNull();
  await click('Ask');
  expect(await screen.findByLabelText('Message')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('renders a daily limit with its reset time', async () => {
  mount({ open: async () => ({ error: { code: 'LIMIT_REACHED', message: 'Daily limit', retryAt: '2026-12-16T00:00:00Z' } }) });
  await click('Ask');
  expect((await screen.findByRole('alert')).textContent).toMatch(/Daily limit.*2026-12-16/);
});
