import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { respond } from '@/app/assistant-actions';
import { Chat, DockedConversation, HeaderPlacement, StartRequest } from '@/app/chat';
import { LayoutState } from '@/app/layout-state';
import { WindowChat, WindowConversation } from '@/app/conversation-window';
import { conversationDefaults } from '@/domains/work-items/core/ports/settings';
import { blockedNotice } from '@/domains/assistant/features/window';
import type { Labels } from '@/domains/assistant/core/services/viewing';
import type { Transport } from '@/platform/events/feed';

const navigation = vi.hoisted(() => ({ path: '/visuals/work', area: null as string | null }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => navigation.path,
  useSearchParams: () => new URLSearchParams(navigation.area ? { area: navigation.area } : {}),
}));
vi.mock('@/app/assistant-actions', async original => {
  const actual = await original<typeof import('@/app/assistant-actions')>();
  return { ...actual, respond: vi.fn(actual.respond) };
});

class FakeChannel {
  static open = new Set<FakeChannel>();
  onmessage: ((event: MessageEvent) => void) | null = null;
  closed = false;
  constructor(readonly name: string) {
    FakeChannel.open.add(this);
  }
  postMessage(data: unknown) {
    if (this.closed) throw new Error('The channel is closed');
    const copy = structuredClone(data);
    for (const other of FakeChannel.open) {
      if (other === this || other.name !== this.name) continue;
      queueMicrotask(() => {
        if (!other.closed) other.onmessage?.(new MessageEvent('message', { data: copy }));
      });
    }
  }
  close() {
    this.closed = true;
    FakeChannel.open.delete(this);
  }
}

const key = 'visuals';
const quiet: Transport = { poll: () => new Promise(() => undefined), stream: () => () => undefined };
let labels: Labels;
let first: { id: string; title: string };
let second: { id: string; title: string };
let windowClosed: boolean;
const focusHint = vi.fn();

function child() {
  const opened = { closed: false, focus: vi.fn(), close: vi.fn(() => {
    opened.closed = true;
  }), location: { href: 'about:blank', replace: vi.fn() } };
  return opened;
}

beforeEach(async () => {
  resetSample();
  FakeChannel.open.clear();
  vi.stubGlobal('BroadcastChannel', FakeChannel);
  windowClosed = false;
  vi.spyOn(window, 'close').mockImplementation(() => {
    windowClosed = true;
  });
  focusHint.mockClear();
  vi.spyOn(window, 'focus').mockImplementation(focusHint);
  Object.defineProperty(window, 'closed', { configurable: true, get: () => windowClosed });
  vi.mocked(respond).mockClear();
  const { work, areas } = await resolvePlace(key);
  const { rows } = await work.list();
  first = rows[0]!;
  second = rows[1]!;
  labels = {
    areas: Object.fromEntries(areas.map(area => [area.id, area.name])),
    requests: Object.fromEntries(rows.map(row => [row.id, row.title])),
  };
  navigation.path = '/' + key + '/work/' + first.id;
  navigation.area = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, 'closed');
});

function page() {
  return <LayoutState initial={conversationDefaults} save={async () => ({ value: undefined })}>
    <Chat place={key}>
      <HeaderPlacement />
      <StartRequest label="New request" href="/visuals/work/new" />
      <DockedConversation place={key} labels={labels} />
    </Chat>
  </LayoutState>;
}

function popup() {
  return <WindowChat place={key} initial="0" transport={quiet}><WindowConversation /></WindowChat>;
}

async function openWindow() {
  const opened = child();
  const open = vi.fn(() => opened);
  vi.stubGlobal('open', open);
  const view = render(page());
  const tab = within(view.container);
  await userEvent.setup().click(tab.getByRole('button', { name: 'Window' }));
  expect(open).toHaveBeenCalledWith('', 'rogo-conversation-' + key, expect.stringMatching(/^popup,width=\d+,height=\d+,left=-?\d+,top=-?\d+$/));
  expect(opened.location.replace).toHaveBeenCalledWith('/' + key + '/conversation');
  expect(tab.getByRole('button', { name: 'Go to window' })).toBeTruthy();
  return { view, tab, opened, open };
}

async function sees(box: ReturnType<typeof within>, text: string) {
  await waitFor(() => expect(box.getByText(/The agent sees|The agent won’t see/).textContent).toContain(text), { timeout: 3000 });
}

it('gives the window what the page shows, follows navigation and clears it when the page goes', async () => {
  const opened = await openWindow();
  const win = within(render(popup()).container);
  await sees(win, 'The agent sees Request ' + first.title);

  navigation.path = '/' + key + '/work';
  navigation.area = 'cards';
  opened.view.rerender(page());
  await sees(win, 'The agent sees Area Cards');
  navigation.path = '/' + key + '/work/' + second.id;
  opened.view.rerender(page());
  await sees(win, 'Request ' + second.title + ', Area Cards');

  const forged = new FakeChannel('rogo-conversation-' + key);
  forged.postMessage({ from: 'page', page: 'forged', type: 'viewing', seen: [{ kind: 'script', id: 'x', label: '<b>x</b>' }] });
  forged.postMessage({ from: 'page', page: 'forged', type: 'viewing', seen: 'Request Forged' });
  forged.postMessage('viewing');
  await new Promise(resolve => setTimeout(resolve, 20));
  await sees(win, 'Request ' + second.title + ', Area Cards');

  opened.view.unmount();
  await waitFor(() => expect(win.queryByText(/The agent sees/)).toBeNull());

  const again = within(render(page()).container);
  expect(await again.findByRole('button', { name: 'Go to window' })).toBeTruthy();
  await sees(win, 'Request ' + second.title);

  await userEvent.setup().type(await win.findByLabelText('Message'), 'What is open?');
  await userEvent.setup().click(win.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(respond).toHaveBeenCalled());
  expect(vi.mocked(respond).mock.calls.at(-1)?.[5]).toEqual([{ kind: 'request', id: second.id }, { kind: 'area', id: 'cards' }]);
}, 10000);

it('keeps Leave out in the window while the page changes', async () => {
  const opened = await openWindow();
  const win = within(render(popup()).container);
  await sees(win, 'The agent sees Request ' + first.title);
  await userEvent.setup().click(win.getByRole('button', { name: 'Leave out' }));
  navigation.path = '/' + key + '/work/' + second.id;
  opened.view.rerender(page());
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(win.getByText(/The agent won’t see what’s open/)).toBeTruthy();
  await userEvent.setup().type(win.getByLabelText('Message'), 'Nothing open');
  await userEvent.setup().click(win.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(respond).toHaveBeenCalled());
  expect(vi.mocked(respond).mock.calls.at(-1)?.[5]).toEqual([]);
}, 10000);

it('tells the person when the browser blocks the window and keeps the conversation in the page', async () => {
  const open = vi.fn(() => null);
  vi.stubGlobal('open', open);
  const tab = within(render(page()).container);
  const user = userEvent.setup();
  await user.click(tab.getByRole('button', { name: 'Window' }));
  expect(open).toHaveBeenCalledOnce();
  expect(tab.getByRole('alert').textContent).toContain(blockedNotice);
  expect(tab.getByRole('button', { name: 'Panels' }).getAttribute('aria-pressed')).toBe('true');
  expect(tab.getByRole('button', { name: 'Window' }).getAttribute('aria-pressed')).toBe('false');
  expect(tab.queryByRole('button', { name: 'Go to window' })).toBeNull();
  await user.click(tab.getByRole('button', { name: 'Dismiss' }));
  expect(tab.queryByRole('alert')).toBeNull();
});

it('puts the conversation back from either window and goes to the window, opening it again by name', async () => {
  const { tab, opened, open } = await openWindow();
  const win = within(render(popup()).container);
  await sees(win, 'The agent sees Request ' + first.title);
  const user = userEvent.setup();

  await user.click(tab.getByRole('button', { name: 'Go to window' }));
  expect(opened.focus).toHaveBeenCalled();
  expect(open).toHaveBeenCalledOnce();
  await waitFor(() => expect(focusHint).toHaveBeenCalled());

  await user.click(tab.getByRole('button', { name: 'Put back' }));
  expect(opened.close).toHaveBeenCalled();
  await waitFor(() => expect(windowClosed).toBe(true));
  expect(tab.getByRole('button', { name: 'Panels' }).getAttribute('aria-pressed')).toBe('true');
  expect(tab.queryByRole('button', { name: 'Go to window' })).toBeNull();

  windowClosed = false;
  await user.click(tab.getByRole('button', { name: 'Window' }));
  expect(open).toHaveBeenCalledTimes(2);
  expect(await tab.findByRole('button', { name: 'Go to window' })).toBeTruthy();
  opened.closed = true;
  await user.click(tab.getByRole('button', { name: 'Go to window' }));
  expect(open).toHaveBeenCalledTimes(3);
  expect(open).toHaveBeenLastCalledWith('', 'rogo-conversation-' + key, expect.any(String));
  await user.click(win.getByRole('button', { name: 'Put back in the page' }));
  expect(windowClosed).toBe(true);
  await waitFor(() => expect(tab.queryByRole('button', { name: 'Go to window' })).toBeNull());
  expect(tab.getByRole('button', { name: 'Panels' }).getAttribute('aria-pressed')).toBe('true');
}, 10000);

it('puts /new in the window from New request and remembers where the window was', async () => {
  const saves: unknown[] = [];
  const opened = child();
  vi.stubGlobal('open', vi.fn(() => opened));
  const view = render(<LayoutState initial={{ ...conversationDefaults, window: { width: 500, height: 700, left: 10, top: 20 } }}
    save={async value => {
      saves.push(value);
      return { value: undefined };
    }}>
    <Chat place={key}>
      <HeaderPlacement />
      <StartRequest label="New request" href="/visuals/work/new" />
      <DockedConversation place={key} labels={labels} />
    </Chat>
  </LayoutState>);
  const tab = within(view.container);
  vi.spyOn(window, 'screen', 'get').mockReturnValue({ availWidth: 1600, availHeight: 1000, availLeft: 0, availTop: 0 } as unknown as Screen);
  await userEvent.setup().click(tab.getByRole('button', { name: 'Window' }));
  expect(vi.mocked(window.open)).toHaveBeenLastCalledWith('', 'rogo-conversation-' + key, 'popup,width=500,height=700,left=10,top=20');
  const win = within(render(popup()).container);
  const box = await win.findByLabelText<HTMLTextAreaElement>('Message');
  await waitFor(() => expect(box.disabled).toBe(false));
  await userEvent.setup().click(tab.getByRole('button', { name: 'New request' }));
  await waitFor(() => expect(box.value).toBe('/new '));
  Object.defineProperties(window, { outerWidth: { configurable: true, value: 640 }, outerHeight: { configurable: true, value: 800 } });
  window.dispatchEvent(new Event('pagehide'));
  await waitFor(() => expect(saves.at(-1)).toMatchObject({ window: { width: 640, height: 800 } }), { timeout: 2000 });
}, 10000);
