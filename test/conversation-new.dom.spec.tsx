import { useEffect, useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { current, earlier, files, history, pin, rename, respond, start, stop, upload } from '@/app/assistant-actions';
import { find, since, status } from '@/app/conversation-lookup';
import { ConversationProvider, type Signal } from '@/domains/assistant/features/conversation/state';
import { ConversationPane, type PaneLayout } from '@/domains/assistant/features/conversation/pane';

beforeEach(resetSample);
const key = 'visuals';
const actions = {
  current: current.bind(null, key), start: start.bind(null, key), earlier: earlier.bind(null, key), history: history.bind(null, key),
  respond: respond.bind(null, key), upload: upload.bind(null, key), files: files.bind(null, key), stop: stop.bind(null, key),
  rename: rename.bind(null, key), pin: pin.bind(null, key),
};
const lookup = { find: find.bind(null, key), status: status.bind(null, key), since: since.bind(null, key) };

function mount(overrides: Partial<typeof actions> = {}, layout: PaneLayout = { placement: 'Panels', dock: { open: true, width: 400 } }) {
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
    return <ConversationProvider actions={commands} place={key} signal={signal} refresh={vi.fn()}>
      <ConversationPane layout={layout} seen={[]} lookup={lookup} onLayout={vi.fn()} />
    </ConversationProvider>;
  }
  return render(<Sample />);
}

async function say(text: string) {
  const user = userEvent.setup();
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  await user.type(box, text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
}

function newButton() {
  return screen.getByRole('button', { name: 'New conversation' }) as HTMLButtonElement;
}

it('starts an empty conversation and keeps the one before under Earlier', async () => {
  mount();
  await say('Narrow cards');
  await screen.findByText('Narrow cards');
  await waitFor(() => expect(newButton().disabled).toBe(false), { timeout: 3000 });
  const user = userEvent.setup();
  await user.click(newButton());
  await waitFor(() => expect(screen.queryByText('Narrow cards')).toBeNull());
  expect(screen.queryByText('What would you like to change?')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Earlier' }));
  const sheet = within(await screen.findByRole('region', { name: 'Earlier conversations' }));
  const items = await sheet.findAllByRole('listitem');
  await user.click(within(items[0]!).getAllByRole('button')[0]!);
  expect(await screen.findByText('Narrow cards')).toBeTruthy();
  expect(screen.getByText(/an earlier conversation/)).toBeTruthy();
});

it('keeps New conversation off while a turn runs', async () => {
  let release = () => undefined as void;
  mount({ respond: async (...args) => {
    await new Promise<void>(resolve => {
      release = resolve;
    });
    return actions.respond(...args);
  } });
  await waitFor(() => expect(newButton().disabled).toBe(false));
  await say('Narrow cards');
  await waitFor(() => expect(newButton().disabled).toBe(true));
  release();
  await waitFor(() => expect(screen.getAllByText('Narrow cards').length).toBeGreaterThan(0));
});

it('offers New conversation in the phone sheet and the full screen too', async () => {
  for (const placement of ['Full', 'Bar'] as const) {
    const view = mount({}, { placement, dock: { open: true, width: 400 } });
    await waitFor(() => expect(newButton().disabled).toBe(false));
    view.unmount();
  }
});
