import { expect, it } from 'vitest';
import { commandsFor, dayOf, editDraft, localCommand, timeOf, windowStart } from '@/domains/assistant/core/services/commands';
import { parseCsv } from '@/domains/assistant/core/services/csv';
import { viewingLine, viewingOf } from '@/domains/assistant/core/services/viewing';
import { changedSince, inFlight, startOfYesterday, waitingOn } from '@/domains/work-items/core/services/brief';
import type { Row } from '@/domains/work-items/core/ports/work';

it('suggests commands while the first word is typed and keeps /find and /status in the page', () => {
  expect(commandsFor('/').map(command => command.name)).toEqual(['new', 'find', 'status', 'area', 'edit']);
  expect(commandsFor('/E').map(command => command.name)).toEqual(['edit']);
  expect(commandsFor('/new ')).toEqual([]);
  expect(commandsFor('hello')).toEqual([]);
  expect(localCommand('/find  rate fees ')).toEqual({ command: 'find', text: 'rate fees' });
  expect(localCommand('/STATUS')).toEqual({ command: 'status', text: '' });
  expect(localCommand('/findings')).toBeNull();
  expect(localCommand('/new x')).toBeNull();
  expect(editDraft({ summary: 'Show fees', reason: 'Beside the rate' })).toBe('/edit Show fees\nBeside the rate');
});

it('keeps the recent window and reaches back to what must stay visible', () => {
  expect(windowStart(100, 40, [])).toBe(60);
  expect(windowStart(30, 40, [])).toBe(0);
  expect(windowStart(100, 40, [12, 80])).toBe(12);
});

it('names days and times and ignores bad stamps', () => {
  const now = new Date(2026, 11, 17, 12);
  expect(dayOf(new Date(2026, 11, 17, 8).toISOString(), now)).toBe('Today');
  expect(dayOf(new Date(2026, 11, 16, 23).toISOString(), now)).toBe('Yesterday');
  expect(dayOf(new Date(2026, 11, 1, 9).toISOString(), now)).toBe('Tuesday 1 December');
  expect(dayOf(new Date(2025, 11, 1, 9).toISOString(), now)).toContain('2025');
  expect(dayOf('nope', now)).toBeNull();
  expect(dayOf(undefined, now)).toBeNull();
  expect(timeOf(new Date(2026, 11, 17, 9, 5).toISOString())).toBe('09:05');
  expect(timeOf('nope')).toBeNull();
});

it('reads CSV with quotes, commas, line breaks and a row limit', () => {
  expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n"two\nlines",\n').rows).toEqual([['a', 'b'], ['x, y', 'say "hi"'], ['two\nlines', '']]);
  expect(parseCsv('a\nb\nc', 2)).toEqual({ rows: [['a'], ['b']], more: true });
  expect(parseCsv('')).toEqual({ rows: [], more: false });
});

it('says what is open from the address, at most three, with labels', () => {
  const labels = { areas: { cards: 'Cards' }, requests: { 'RQ 1': 'Fit the rate' } };
  expect(viewingOf('/visuals/work/RQ%201', 'cards', labels)).toEqual([
    { kind: 'request', id: 'RQ 1', label: 'Fit the rate' }, { kind: 'area', id: 'cards', label: 'Cards' },
  ]);
  expect(viewingOf('/visuals/work/new', null, labels)).toEqual([]);
  expect(viewingOf('/visuals/work', 'unknown', labels)).toEqual([]);
  expect(viewingOf('/visuals/work/other', null, labels)).toEqual([{ kind: 'request', id: 'other', label: 'This request' }]);
  expect(viewingLine(viewingOf('/visuals/work/RQ%201', 'cards', labels))).toBe('Request Fit the rate, Area Cards');
});

it('briefs what moved since yesterday and what waits, and lists work in flight', () => {
  const row = (id: string, changed: string | null, waitingOn: 'you' | null, bucket: 'flight' | 'open' | 'done') =>
    ({ id, number: id, title: id, status: { changed, waitingOn, bucket } }) as unknown as Row;
  const now = new Date(2026, 11, 17, 12);
  const since = startOfYesterday(now);
  expect(since).toEqual(new Date(2026, 11, 16));
  const rows = [
    row('old', new Date(2026, 11, 10).toISOString(), null, 'flight'),
    row('moved', new Date(2026, 11, 16, 9).toISOString(), null, 'done'),
    row('waits', new Date(2026, 11, 17, 9).toISOString(), 'you', 'open'),
  ];
  expect(changedSince(rows, since).map(item => item.id)).toEqual(['moved']);
  expect(waitingOn(rows).map(item => item.id)).toEqual(['waits']);
  expect(inFlight(rows).map(item => item.id)).toEqual(['waits', 'old']);
});
