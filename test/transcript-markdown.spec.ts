import { expect, it } from 'vitest';
import type { Turn } from '@/domains/assistant/core/ports/assistant';
import { transcriptMarkdown } from '@/domains/assistant/core/services/transcript-markdown';

const turns: Turn[] = [
  { sequence: 1, at: '2026-12-15T09:10:00Z', message: { author: 'You', text: 'The rate is cut off.' }, viewing: ['Request RQ-128'],
    files: [{ id: 'f', name: 'card.png', contentType: 'image/png', bytes: 3 }] },
  { sequence: 2, at: '2026-12-15T09:11:00Z', message: { author: 'Agent', text: 'It wraps under **the fee**.\n\n- Cards view' } },
  { sequence: 3, at: '2026-12-15T09:11:00Z', question: { id: 'q', questions: [
    { id: 'which', text: 'Which cards?', choices: [{ id: 'all', label: 'All cards' }] },
    { id: 'why', text: 'What should stay?', choices: [] },
  ] } },
  { sequence: 4, at: '2026-12-15T09:12:00Z', answered: { id: 'q', complete: true, answers: [
    { questionId: 'which', choiceId: 'all' }, { questionId: 'why', text: 'The full rate' },
  ] } },
  { sequence: 5, at: '2026-12-15T09:13:00Z', comparison: { title: 'Rate on narrow cards', surface: 'Cards', why: 'Fit', before: [], after: [] } },
  { sequence: 6, at: '2026-12-15T09:13:00Z', diagram: { title: 'How a request moves', kind: 'flowchart', source: 'flowchart LR' } },
  { sequence: 7, at: '2026-12-15T09:13:00Z', mockup: { fileId: 'm', title: 'Full rate on narrow cards' } },
  { sequence: 8, at: '2026-12-15T09:13:00Z', activity: { title: 'This week', since: 'a', until: 'b', rows: [], totals: [], cut: 0 } },
  { sequence: 9, at: '2026-12-15T09:14:00Z', file: { id: 'd', key: 'k', name: 'Requests', format: 'csv', version: 2, bytes: 9 } },
  { sequence: 10, at: '2026-12-15T09:14:00Z', images: [{ fileId: 'before', label: 'Before' }, { fileId: 'after', label: 'After' }] },
  { sequence: 11, at: '2026-12-15T09:15:00Z', proposal: { id: 'p', summary: 'Show the full rate', reason: 'Fit', status: 'pending', canUndo: false } },
  { sequence: 12, at: '2026-12-15T09:16:00Z', decision: { id: 'p', outcome: 'accepted' } },
  { sequence: 13, at: '2026-12-15T09:17:00Z', notice: 'Stopped' },
];

it('writes the conversation as Markdown, one line for each picture, file and proposal', () => {
  expect(transcriptMarkdown('Narrow cards', turns)).toBe([
    '# Narrow cards',
    '**You** (2026-12-15 09:10 UTC)',
    'The rate is cut off.',
    '_About Request RQ-128_',
    'Files: card.png',
    '**Agent** (2026-12-15 09:11 UTC)',
    'It wraps under **the fee**.\n\n- Cards view',
    '- Which cards?\n\n- What should stay?',
    '**You** (2026-12-15 09:12 UTC)',
    '- Which cards? All cards\n\n- What should stay? The full rate',
    '**Agent** (2026-12-15 09:13 UTC)',
    'Screen comparison: Rate on narrow cards',
    'Diagram: How a request moves',
    'Mockup: Full rate on narrow cards',
    'Activity chart: This week',
    'File: Requests (version 2)',
    'Pictures: Before, After',
    'Proposal: Show the full rate (accepted)',
    '_Stopped_',
  ].join('\n\n') + '\n');
});

it('orders turns by sequence and writes only the title for an empty conversation', () => {
  expect(transcriptMarkdown('Empty', [])).toBe('# Empty\n');
  const reversed = transcriptMarkdown('Two', [
    { sequence: 2, message: { author: 'Agent', text: 'Second' } },
    { sequence: 1, message: { author: 'You', text: 'First' } },
  ]);
  expect(reversed).toBe('# Two\n\n**You**\n\nFirst\n\n**Agent**\n\nSecond\n');
});
