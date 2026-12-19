import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Thread, Turn, Updates } from '@/domains/assistant/core/ports/assistant';
import type { Seen } from '@/domains/assistant/core/services/viewing';
import { Composer } from '@/domains/assistant/features/conversation/composer';
import { ConversationProvider, type ConversationActions } from '@/domains/assistant/features/conversation/state';
import { Transcript } from '@/domains/assistant/features/conversation/transcript';

process.env.TZ = 'UTC';

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: mermaid }));

const reactId = /«[^»]*»|:r[0-9a-z]+:|_r_[0-9a-z]+_/g;

function stable(container: HTMLElement) {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll('*')]) {
    for (const { name, value } of [...element.attributes]) {
      const normal = value.replace(reactId, '«id»');
      if (normal !== value) element.setAttribute(name, normal);
    }
  }
  return copy;
}

const now = new Date('2026-12-15T16:00:00Z');

const turns: Turn[] = [
  { sequence: 1, at: '2026-12-11T09:05:00Z', summarised: { upTo: 0, at: '2026-12-11T09:05:00Z' } },
  { sequence: 2, at: '2026-12-11T09:10:00Z', message: { author: 'You', text: 'The interest rate is cut off on narrow cards.' },
    viewing: ['Request RQ-128', 'Area Cards'],
    files: [{ id: 'up-1', name: 'narrow-card.png', contentType: 'image/png', bytes: 48_213 }] },
  { sequence: 3, at: '2026-12-11T09:11:00Z', files: [{ id: 'up-2', name: 'notes.md', contentType: 'text/markdown', bytes: 512 }] },
  { sequence: 4, at: '2026-12-14T10:00:00Z', message: { author: 'Agent', text: [
    '## What I found',
    '',
    'The rate wraps under **the fee** on cards narrower than `320px`.',
    '',
    '- Cards view',
    '- Compare view',
    '',
    '| Width | Rate shown |',
    '| :--- | ---: |',
    '| 320 | No |',
    '| 400 | Yes |',
    '',
    '```',
    'rate: 4.2%',
    '```',
  ].join('\n') } },
  { sequence: 5, at: '2026-12-14T10:01:00Z', notice: 'The agent could not answer just now.' },
  { sequence: 6, at: '2026-12-14T10:02:00Z', question: { id: 'q1', questions: [
    { id: 'which', text: 'Which cards?', choices: [{ id: 'all', label: 'All cards' }, { id: 'rates', label: 'Rate cards only' }] },
    { id: 'why', text: 'What should stay visible?', choices: [] },
  ] } },
  { sequence: 7, at: '2026-12-14T10:03:00Z', answered: { id: 'q1', complete: true, answers: [
    { questionId: 'which', choiceId: 'rates' }, { questionId: 'why', text: 'The full rate' },
  ] } },
  { sequence: 8, at: '2026-12-14T10:04:00Z', comparison: {
    title: 'Rate on narrow cards', surface: 'Cards', why: 'Keep the full rate on one line.',
    before: [{ label: 'Card', change: 'changed', layout: 'column', items: [
      { label: 'Interest rate', change: 'changed', type: 'text', note: 'cut off' },
      { label: 'Fee', change: 'unchanged', type: 'text' },
    ] }],
    after: [{ label: 'Card', change: 'changed', layout: 'column', items: [
      { label: 'Interest rate', change: 'changed', type: 'text' },
      { label: 'Fee', change: 'moved', type: 'text' },
      { label: 'Details', change: 'added', type: 'button' },
    ] }],
  } },
  { sequence: 9, at: '2026-12-14T10:05:00Z', activity: {
    title: 'This week', since: '2026-12-14T00:00:00Z', until: '2026-12-19T00:00:00Z', cut: 0,
    rows: [
      { person: 'Anna Clarke', at: '2026-12-14T09:40:00Z', what: 'Card layout for narrow screens', size: 'M' },
      { person: 'Rogo', at: '2026-12-15T11:05:00Z', what: 'Show the full rate on narrow cards', size: 'L', request: 'RQ-128', requestedBy: 'Ben Okafor' },
      { person: 'Ben Okafor', at: '2026-12-16T15:20:00Z', what: 'Fix the fee rounding', size: 'S' },
    ],
    totals: [
      { person: 'Anna Clarke', changes: 1, S: 0, M: 1, L: 0 },
      { person: 'Rogo', changes: 1, S: 0, M: 0, L: 1 },
      { person: 'Ben Okafor', changes: 1, S: 1, M: 0, L: 0 },
    ],
  } },
  { sequence: 10, at: '2026-12-14T10:06:00Z', diagram: { title: 'How a request moves', kind: 'flowchart', source: 'flowchart LR\n  A[You ask] --> B[Rogo builds]' } },
  { sequence: 11, at: '2026-12-14T10:07:00Z', images: [{ fileId: 'img-1', label: 'Before' }, { fileId: 'img-2', label: 'After' }] },
  { sequence: 12, at: '2026-12-14T10:08:00Z', file: { id: 'f-1', key: 'rates', name: 'Rates', format: 'csv', version: 1, bytes: 900 } },
  { sequence: 13, at: '2026-12-14T10:09:00Z', file: { id: 'f-2', key: 'rates', name: 'Rates', format: 'csv', version: 2, bytes: 2_400_000 } },
  { sequence: 14, at: '2026-12-14T10:10:00Z', file: { id: 'f-3', key: 'summary', name: 'Summary', format: 'docx', version: 1, bytes: 20_480 } },
  { sequence: 15, at: '2026-12-15T09:00:00Z', proposal: {
    id: 'p-accepted', summary: 'Rename the area Cards to Product cards', reason: 'You asked for a clearer name.',
    before: 'Cards', after: 'Product cards', status: 'pending', canUndo: false,
  } },
  { sequence: 16, at: '2026-12-15T09:01:00Z', decision: { id: 'p-accepted', outcome: 'accepted' } },
  { sequence: 17, at: '2026-12-15T09:01:00Z', undoable: 'p-accepted' },
  { sequence: 18, at: '2026-12-15T09:02:00Z', proposal: {
    id: 'p-undone', summary: 'Move RQ-129 to Compare view', reason: '', status: 'pending', canUndo: false,
  } },
  { sequence: 19, at: '2026-12-15T09:03:00Z', decision: { id: 'p-undone', outcome: 'accepted' } },
  { sequence: 20, at: '2026-12-15T09:04:00Z', decision: { id: 'p-undone', outcome: 'undone' } },
  { sequence: 21, at: '2026-12-15T09:05:00Z', proposal: {
    id: 'p-failed', summary: 'Close RQ-125', reason: 'It shipped.', status: 'pending', canUndo: false,
  } },
  { sequence: 22, at: '2026-12-15T09:06:00Z', decision: { id: 'p-failed', outcome: 'failed' } },
  { sequence: 23, at: '2026-12-15T09:07:00Z', proposal: {
    id: 'p-expired', summary: 'Raise RQ-133 to urgent', reason: 'It blocks the release.', status: 'expired', canUndo: false,
  } },
  { sequence: 24, at: '2026-12-15T09:08:00Z', proposal: {
    id: 'p-dismissed', summary: 'Delete RQ-101', reason: 'It is a duplicate.', status: 'pending', canUndo: false,
  } },
  { sequence: 25, at: '2026-12-15T09:09:00Z', decision: { id: 'p-dismissed', outcome: 'dismissed' } },
  { sequence: 26, at: '2026-12-15T09:10:00Z', proposal: {
    id: 'p-pending', summary: 'Create the request “Show the full rate on narrow cards”', reason: 'This is what you described.',
    parts: [{ title: 'Narrow card layout', waitsFor: [] }, { title: 'Compare view rate', waitsFor: ['Narrow card layout'] }],
    before: 'The rate is cut off', after: 'The full rate on one line', status: 'pending', canUndo: false,
  } },
  { sequence: 27, at: '2026-12-15T09:11:00Z', question: { id: 'q2', questions: [
    { id: 'when', text: 'When do you need it?', choices: [{ id: 'week', label: 'This week' }, { id: 'later', label: 'Later' }] },
  ] } },
  { sequence: 28, at: '2026-12-15T09:12:00Z', mockup: { fileId: 'm-1', title: 'Full rate on narrow cards' } },
];

const mockupPage = '<!doctype html><html><body><section data-mockup="before">Rate cut off</section><section data-mockup="after">Full rate</section></body></html>';
vi.stubGlobal('fetch', async () => new Response(mockupPage));

it('renders every kind of turn in the transcript', async () => {
  mermaid.render.mockResolvedValue({ svg: '<svg viewBox="0 0 320 120"><text>You ask</text></svg>' });
  const { container } = render(<Transcript events={turns} base="/visuals/conversations/c-1/" now={now}
    busy={false} ended={false} respond={vi.fn()} edit={vi.fn()} />);
  await screen.findByRole('img', { name: 'How a request moves' });
  await waitFor(() => expect(container.querySelector('.diagram-drawing svg text')?.textContent).toBe('You ask'));
  await screen.findByTitle('Full rate on narrow cards');
  expect(stable(container)).toMatchSnapshot();
});

it('renders an ended transcript without actions or an open question form', async () => {
  mermaid.render.mockResolvedValue({ svg: '<svg viewBox="0 0 320 120"><text>You ask</text></svg>' });
  const { container } = render(<Transcript events={turns} base="/visuals/conversations/c-1/" now={now}
    busy={false} ended respond={vi.fn()} edit={vi.fn()} />);
  await screen.findByRole('img', { name: 'How a request moves' });
  await screen.findByTitle('Full rate on narrow cards');
  expect(stable(container)).toMatchSnapshot();
});

const thread: Thread = { id: 'c-1', subject: { kind: 'area', id: 'cards' }, title: 'Narrow cards', pinned: false, state: 'Waiting for you' };
const seen: Seen[] = [{ kind: 'request', id: 'RQ-128', label: 'Interest rate is cut off on narrow cards' }];

function mountComposer(respond: ConversationActions['respond'], state: Thread['state'] = 'Waiting for you') {
  const log: Updates = { thread: { ...thread, state }, events: [], cursor: 0 };
  const actions: ConversationActions = {
    current: async () => ({ value: log.thread }),
    start: async () => ({ value: log.thread }),
    earlier: async () => ({ value: { threads: [], older: null, pinned: [] } }),
    history: async () => ({ value: log }),
    respond,
    upload: vi.fn(),
    files: async () => ({ value: [] }),
    stop: async () => ({ value: undefined }), rename: vi.fn(), pin: vi.fn(),
  };
  return render(<ConversationProvider actions={actions} place="visuals" refresh={vi.fn()}>
    <Composer seen={seen} local={vi.fn()} />
  </ConversationProvider>);
}

it('renders the composer ready to send', async () => {
  const { container } = mountComposer(vi.fn());
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  fireEvent.change(box, { target: { value: 'Keep the rate on one line' } });
  await waitFor(() => expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(false));
  expect(stable(container)).toMatchSnapshot();
});

it('renders the composer disabled while a turn runs', async () => {
  const { container } = mountComposer(() => new Promise(() => undefined));
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  fireEvent.change(box, { target: { value: 'Keep the rate on one line' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(true));
  expect(stable(container)).toMatchSnapshot();
});

it('renders the composer while the agent works, with a queued message and Stop', async () => {
  const { container } = mountComposer(vi.fn(), 'Working');
  const box = await screen.findByLabelText('Message');
  await waitFor(() => expect(box.hasAttribute('disabled')).toBe(false));
  fireEvent.change(box, { target: { value: 'Then show the fees' } });
  fireEvent.keyDown(box, { key: 'Enter', altKey: true });
  await screen.findByRole('listitem', { name: 'Then show the fees' });
  fireEvent.change(box, { target: { value: 'Only the rate' } });
  expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  expect(stable(container)).toMatchSnapshot();
});
