import { useEffect, useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { current, earlier, files, history, pin, rename, respond, start, stop, upload } from '@/app/assistant-actions';
import { find, since, status } from '@/app/conversation-lookup';
import { LayoutState, useLayout } from '@/app/layout-state';
import { Composer } from '@/domains/assistant/features/conversation/composer';
import { ConversationProvider, type Signal } from '@/domains/assistant/features/conversation/state';
import { ConversationPane } from '@/domains/assistant/features/conversation/pane';
import { conversationDefaults, type ConversationSettings } from '@/domains/work-items/core/ports/settings';

beforeEach(resetSample);
const key = 'visuals';
const actions = {
  current: current.bind(null, key), start: start.bind(null, key), earlier: earlier.bind(null, key), history: history.bind(null, key),
  respond: respond.bind(null, key), upload: upload.bind(null, key), files: files.bind(null, key), stop: stop.bind(null, key),
  rename: rename.bind(null, key), pin: pin.bind(null, key),
};
const lookup = { find: find.bind(null, key), status: status.bind(null, key), since: since.bind(null, key) };

function mount(initial: ConversationSettings, save: (value: ConversationSettings) => Promise<{ ok: true; value: undefined }>) {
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
    return <LayoutState initial={initial} save={save}>
      <ConversationProvider actions={actions} place={key} signal={signal} refresh={vi.fn()}>
        <ConversationPane layout={{ placement: 'Panels', dock: { open: true, width: 400 } }} seen={[]} lookup={lookup} onLayout={vi.fn()} />
      </ConversationProvider>
    </LayoutState>;
  }
  return render(<Sample />);
}

it('sets the answer length from the composer and saves it with the layout', async () => {
  const save = vi.fn(async () => ({ ok: true as const, value: undefined }));
  mount(conversationDefaults, save);
  const group = await screen.findByRole('group', { name: 'Answer length' });
  expect(screen.getByRole('button', { name: 'Normal' }).getAttribute('aria-pressed')).toBe('true');
  await userEvent.click(screen.getByRole('button', { name: 'Short' }));
  expect(screen.getByRole('button', { name: 'Short' }).getAttribute('aria-pressed')).toBe('true');
  await waitFor(() => expect(save).toHaveBeenCalledWith({ ...conversationDefaults, reply: 'Short' }));
  expect(group.isConnected).toBe(true);
});

it('starts from the saved length', async () => {
  mount({ ...conversationDefaults, reply: 'Detailed' }, vi.fn(async () => ({ ok: true as const, value: undefined })));
  expect((await screen.findByRole('button', { name: 'Detailed' })).getAttribute('aria-pressed')).toBe('true');
});

type Saved = { value: undefined; error?: never } | { error: { code: 'UNAVAILABLE'; message: string; retryAt: undefined }; value?: never };

function mountComposer(initial: ConversationSettings, save: (value: ConversationSettings) => Promise<Saved>, order: string[] = []) {
  const thread = { id: 'c-1', subject: { kind: 'product' as const, id: 'p-1' }, title: 'Visuals', pinned: false, state: 'Waiting for you' as const };
  const respond = vi.fn(async (_op: string, _id: string, _command: string, value: unknown) => {
    order.push('send ' + String(value));
    return { value: undefined };
  });
  const actions = {
    current: async () => ({ value: thread }),
    start: async () => ({ value: thread }),
    earlier: async () => ({ value: { threads: [], older: null, pinned: [] } }),
    history: async () => ({ value: { thread, events: [], cursor: 0 } }),
    respond, stop: vi.fn(), rename: vi.fn(), pin: vi.fn(), upload: vi.fn(), files: vi.fn(),
  };
  let stale: ConversationSettings | undefined;
  function Mover() {
    const { layout, update } = useLayout();
    stale ??= layout;
    return <button type="button" onClick={() => update({ ...stale!, panels: { ...stale!.panels, dock: { open: true, width: 480 } } })}>Move panel</button>;
  }
  const view = render(<LayoutState initial={initial} save={async value => {
    order.push('save ' + (value.reply ?? 'none'));
    return save(value);
  }}>
    <Mover />
    <ConversationProvider actions={actions} place={key} refresh={vi.fn()}>
      <Composer seen={[]} local={vi.fn()} />
    </ConversationProvider>
  </LayoutState>);
  return { ...view, respond };
}

const ok = async (): Promise<Saved> => ({ value: undefined });

it('keeps the length through a reload and an older layout write', async () => {
  const saves: ConversationSettings[] = [];
  const first = mountComposer(conversationDefaults, async value => {
    saves.push(value);
    return ok();
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Short' }));
  await userEvent.click(screen.getByRole('button', { name: 'Move panel' }));
  expect(screen.getByRole('button', { name: 'Short' }).getAttribute('aria-pressed')).toBe('true');
  await waitFor(() => expect(saves.at(-1)).toEqual({ ...conversationDefaults, reply: 'Short', panels: { ...conversationDefaults.panels, dock: { open: true, width: 480 } } }));
  expect(saves.every(value => value.reply === 'Short')).toBe(true);
  first.unmount();
  mountComposer(saves.at(-1)!, ok);
  expect((await screen.findByRole('button', { name: 'Short' })).getAttribute('aria-pressed')).toBe('true');
});

it('sends only after the new length is saved', async () => {
  const order: string[] = [];
  let release: () => void = () => undefined;
  const { respond } = mountComposer(conversationDefaults, () => new Promise(done => {
    release = () => done({ value: undefined });
  }), order);
  await userEvent.click(await screen.findByRole('button', { name: 'Detailed' }));
  const box = screen.getByLabelText<HTMLTextAreaElement>('Message');
  await userEvent.type(box, 'Why is the rate cut?{Enter}');
  await new Promise(done => setTimeout(done, 50));
  expect(respond).not.toHaveBeenCalled();
  release();
  await waitFor(() => expect(respond).toHaveBeenCalledOnce());
  expect(order).toEqual(['save Detailed', 'send Why is the rate cut?']);
});

it('says when the length could not be saved and shows the one kept', async () => {
  mountComposer({ ...conversationDefaults, reply: 'Normal' }, async () => ({ error: { code: 'UNAVAILABLE', message: 'Not up to date', retryAt: undefined } }));
  await userEvent.click(await screen.findByRole('button', { name: 'Short' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t save the answer length. It stays Normal.');
  expect(screen.getByRole('button', { name: 'Normal' }).getAttribute('aria-pressed')).toBe('true');
});
