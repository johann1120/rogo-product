import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Thread } from '@/domains/assistant/core/ports/assistant';
import { mockupPolicy, withoutNavigation } from '@/domains/assistant/core/services/mockup';
import { MockupView } from '@/domains/assistant/features/conversation/mockup-view';
import { ConversationProvider, type ConversationActions } from '@/domains/assistant/features/conversation/state';
import { mockupSample } from '@/domains/assistant/infrastructure/script';

const fileId = '6f1c1f0e-7a52-4c47-9f61-5d7b3f0c2a11';
const mockup = { fileId, title: mockupSample.title };
const base = '/visuals/conversations/c-1/';
const html = mockupSample.html.replace('<p class="note">', '<a href="https://example.com/out">Elsewhere</a><p class="note">');

const fetched = vi.fn<(href: string) => Promise<Response>>();

beforeEach(() => {
  fetched.mockReset();
  fetched.mockImplementation(async () => new Response(html, { headers: { 'content-type': 'application/octet-stream' } }));
  vi.stubGlobal('fetch', (href: string) => fetched(href));
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const root = document.documentElement.style;
  for (const [name, value] of [['paper', '#fff'], ['ink', '#1e2420'], ['pine', '#00594a'], ['rule', '#e3e5de'], ['red', 'url(x)']]) {
    root.setProperty('--' + name, value!);
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

async function frameOf(name = mockup.title) {
  return await screen.findByTitle(name) as HTMLIFrameElement;
}

it('shows the model’s page only in a frame sandboxed with no permissions, behind the site’s policy', async () => {
  render(<MockupView mockup={mockup} base={base} />);
  expect(screen.getByRole('status').textContent).toBe('Opening the mockup');
  const frame = await frameOf();
  expect(fetched).toHaveBeenCalledWith(base + fileId);
  expect(frame.getAttribute('sandbox')).toBe('');
  expect(frame.getAttribute('src')).toBeNull();
  const document = frame.getAttribute('srcdoc')!;
  expect(document.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy" content="' + mockupPolicy + '">')).toBe(true);
  expect(mockupPolicy).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  const end = document.indexOf('</style>') + '</style>'.length;
  const [head, page] = [document.slice(0, end), document.slice(end)];
  expect(head).not.toContain('data-mockup');
  expect(page.startsWith('<html lang="en"><head>')).toBe(true);
  expect(page).toContain('data-mockup="before"');
  expect(page).toContain('data-mockup="after"');
  expect(page).toContain('<a>Elsewhere</a>');
  expect(page).not.toContain('example.com');
});

it('removes everything that could leave the page before it is framed', () => {
  const page = new DOMParser().parseFromString([
    '<!doctype html><html><head><base href="https://example.com/"><meta http-equiv="refresh" content="0;url=https://example.com/">',
    '<link rel="prefetch" href="https://example.com/p"><meta charset="utf-8"></head><body>',
    '<a href="https://example.com/a" ping="https://example.com/ping">Away</a><a href="#after">Jump</a>',
    '<map><area href="https://example.com/area"></map><form action="https://example.com/f"><button formaction="https://example.com/b">Go</button></form>',
    '<svg><a xlink:href="https://example.com/svg"><text>Svg</text></a><use href="#shape"/></svg>',
    '<iframe srcdoc="<a href=https://example.com/inner>Inner</a>"></iframe><object data="x"></object><embed src="x">',
    '</body></html>',
  ].join(''), 'text/html');
  const kept = withoutNavigation(page).documentElement.outerHTML;
  expect(kept).not.toContain('example.com');
  expect(page.querySelector('meta[charset]')).not.toBeNull();
  expect(page.querySelectorAll('base, link, meta[http-equiv], iframe, object, embed')).toHaveLength(0);
  expect(page.querySelector('a[href="#after"]')?.textContent).toBe('Jump');
  expect(page.querySelector('use')?.getAttribute('href')).toBe('#shape');
  expect(page.querySelector('form')?.hasAttribute('action')).toBe(false);
  expect(page.body.textContent).toContain('Away');
});

it('maps the site’s colours to the token names the agent writes with and drops unsafe values', async () => {
  render(<MockupView mockup={mockup} base={base} />);
  const head = (await frameOf()).getAttribute('srcdoc')!.split('</style>')[0]!;
  expect(head).toContain('--background:#fff');
  expect(head).toContain('--foreground:#1e2420');
  expect(head).toContain('--primary:#00594a');
  expect(head).toContain('--border:#e3e5de');
  expect(head).not.toContain('--destructive');
});

it('opens the same sandboxed page full size in a dialog and closes it', async () => {
  render(<MockupView mockup={mockup} base={base} />);
  const preview = await frameOf();
  fireEvent.click(screen.getByRole('button', { name: 'Open full size' }));
  const dialog = await screen.findByRole('dialog', { name: mockup.title });
  const full = within(dialog).getByTitle(mockup.title + ', full size');
  expect(full.getAttribute('sandbox')).toBe('');
  expect(full.getAttribute('srcdoc')).toBe(preview.getAttribute('srcdoc'));
  expect(within(dialog).getByRole('link', { name: 'Download' }).getAttribute('href')).toBe(base + fileId + '?download=1');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(fetched).toHaveBeenCalledTimes(1);
});

it('downloads the page through the conversation file route', async () => {
  render(<MockupView mockup={mockup} base={base} />);
  await frameOf();
  const link = screen.getByRole('link', { name: 'Download' });
  expect(link.getAttribute('href')).toBe(base + fileId + '?download=1');
  expect(link.getAttribute('download')).toBe(mockup.title + '.html');
});

it('offers the download when the page cannot be opened', async () => {
  fetched.mockResolvedValue(new Response(null, { status: 404 }));
  render(<MockupView mockup={mockup} base={base} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Download it');
  expect(screen.queryByTitle(mockup.title)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Open full size' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Download' })).toBeTruthy();
});

const thread: Thread = { id: 'c-1', subject: { kind: 'product', id: 'p-1' }, title: 'Visuals', pinned: false, state: 'Waiting for you' };

it('fetches a mockup’s bytes once per conversation however often it is shown', async () => {
  const actions: ConversationActions = {
    current: async () => ({ value: thread }),
    start: async () => ({ value: thread }),
    earlier: async () => ({ value: { threads: [], older: null, pinned: [] } }),
    history: async () => ({ value: { thread, events: [], cursor: 0 } }),
    respond: vi.fn(),
    upload: vi.fn(),
    files: async () => ({ value: [] }),
    stop: async () => ({ value: undefined }), rename: vi.fn(), pin: vi.fn(),
  };
  const view = (shown: boolean) => <ConversationProvider actions={actions} place="visuals" refresh={vi.fn()}>
    {shown && <MockupView mockup={mockup} base={base} />}
    <MockupView mockup={mockup} base={base} />
  </ConversationProvider>;
  const { rerender } = render(view(true));
  await waitFor(() => expect(screen.getAllByTitle(mockup.title)).toHaveLength(2));
  rerender(view(false));
  rerender(view(true));
  await waitFor(() => expect(screen.getAllByTitle(mockup.title)).toHaveLength(2));
  expect(fetched).toHaveBeenCalledTimes(1);
});
