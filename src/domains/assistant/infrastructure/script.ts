import type { AgentFileFormat, Diagram, Proposal, ProposalPart, Thread, Turn, WorkActivity } from '../core/ports/assistant';

export type Suggestion = {
  kind: 'Request';
  title: string;
  text: string;
  areas: { id: string; name: string }[];
  files: string[];
  parts?: ProposalPart[];
};

export type Action = { kind: 'Action'; command: string; target: string; version?: string };

export type Cue = Omit<Turn, 'sequence'> & { state: Thread['state']; effect?: Suggestion | Action };

const choices = [{ id: 'rate', label: 'Just the rate' }, { id: 'fees', label: 'Rate and fees' }];

export function explain(id: string): Cue[] {
  return [
    {
      state: 'Working',
      message: { author: 'Agent', text: 'The savings card cuts off the annual rate on narrow screens. Giving it a line of its own would keep the full rate visible.' },
    },
    {
      state: 'Waiting for you',
      question: { id, questions: [
        { id: 'visible', text: 'Which details should always stay visible?', choices },
        { id: 'where', text: 'Where do you see the problem?', choices: [] },
      ] },
    },
  ];
}

export function suggest(choice: string, areas: Suggestion['areas'], preview: string, request: string): Cue[] {
  const details = choice === choices[0]!.label ? 'annual rate' : 'annual rate and fees';
  function propose(id: string, ordered: boolean, title: string, text: string): Cue {
    const source = 'Complete ' + details + ' for each card';
    const scope = ordered ? { parts: [
      { title: source, waitsFor: [] },
      { title: 'Display the rate on its own line', waitsFor: [source] },
    ] } : {};
    return {
      state: !ordered ? 'Working' : 'Waiting for you',
      proposal: { id, ...scope, summary: title, reason: text, status: 'pending', canUndo: false,
        ...(!ordered && { before: 'Narrow cards are hard to check.', after: 'You can check a phone preview.' }) },
      effect: { kind: 'Request', title, text, areas, ...scope, files: ['before.svg', 'after.svg'] },
    };
  }
  return [
    {
      state: 'Working',
      message: { author: 'Agent', text: 'Here’s how the card could look with the full rate on its own line.' },
      images: [{ fileId: 'before', label: 'Before' }, { fileId: 'after', label: 'After' }],
    },
    propose(preview, false, 'Preview cards at phone width',
      'Let people preview a narrow savings card to check the ' + details + ' before publishing.'),
    propose(request, true, 'Show the full rate on narrow cards',
      'Keep the ' + details + ' visible on narrow savings cards. Give the rate its own line.'),
  ];
}

export function wantsExport(text: string) {
  return /\bexport\b/i.test(text);
}

export function exportFormatOf(text: string): AgentFileFormat {
  if (/\bpdf\b/i.test(text)) return 'pdf';
  if (/\bword\b|\bdocx\b/i.test(text)) return 'docx';
  if (/\bexcel\b|\bxlsx\b/i.test(text)) return 'xlsx';
  if (/\bweb page\b|\bhtml\b/i.test(text)) return 'html';
  if (/\bmarkdown\b/i.test(text)) return 'markdown';
  return 'csv';
}

const exportRows = [
  ['Request', 'Title', 'Status'],
  ['RQ-142', 'Show the full rate on narrow cards', 'In progress'],
  ['RQ-133', 'Explain the annual fee', 'Waiting for you'],
  ['RQ-101', 'Round the rate to two decimals', 'Done'],
];

function pdfOf(lines: string[]) {
  const text = lines.map((line, index) => 'BT /F1 11 Tf 56 ' + (780 - index * 18) + ' Td (' + line.replace(/[\\()]/g, '\\$&') + ') Tj ET').join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + text.length + ' >>\nstream\n' + text + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return at;
  });
  const xref = body.length;
  body += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
    + offsets.map(at => String(at).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return body;
}

export type Exported = { name: string; format: AgentFileFormat; content: string };

export function exported(format: AgentFileFormat = 'csv'): Exported | null {
  const name = 'Requests';
  if (format === 'csv') return { name, format, content: exportRows.map(row => row.join(',')).join('\r\n') + '\r\n' };
  const [head = [], ...body] = exportRows;
  if (format === 'markdown') {
    const table = [head, head.map(() => '---'), ...body].map(row => '| ' + row.join(' | ') + ' |');
    return { name, format, content: '# Requests\n\n' + table.join('\n') + '\n' };
  }
  if (format === 'html') {
    const cells = (row: string[], tag: string) => '<tr>' + row.map(cell => '<' + tag + '>' + cell + '</' + tag + '>').join('') + '</tr>';
    return { name, format, content: '<!doctype html><html><head><meta charset="utf-8"><title>Requests</title></head><body><h1>Requests</h1><table>'
      + cells(head, 'th') + body.map(row => cells(row, 'td')).join('') + '</table></body></html>\n' };
  }
  if (format === 'pdf') return { name, format, content: pdfOf(['Requests', ...body.map(row => row.join('  '))]) };
  return null;
}

export function wantsDiagram(text: string) {
  return /\b(draw|diagram)\b/i.test(text);
}

export const diagramSample: Diagram = {
  title: 'How a request moves',
  kind: 'flowchart',
  source: [
    'flowchart LR',
    '  A[You ask in the conversation] --> B[Rogo drafts the request]',
    '  B --> C{You accept?}',
    '  C -->|Yes| D[Design and plan]',
    '  C -->|No| A',
    '  D --> E[Built and checked]',
    '  E --> F[Released]',
  ].join('\n'),
};

export function wantsMockup(text: string) {
  return /\bmock(?:-?ups?| up)\b|\bbefore and after\b/i.test(text);
}

export const mockupSample = {
  title: 'Full rate on narrow savings cards',
  html: [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Full rate on narrow savings cards</title><style>',
    'body{margin:0;padding:16px;background:var(--background);color:var(--foreground);font:14px/1.45 system-ui,sans-serif}',
    '.pair{display:flex;flex-wrap:wrap;gap:16px}',
    'section{flex:1 1 220px;display:grid;gap:8px;align-content:start}',
    'h2{margin:0;font-size:13px;color:var(--muted-foreground)}',
    '.phone{width:220px;padding:12px;border:1px solid var(--border);border-radius:14px;background:var(--muted)}',
    '.card{padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--card-foreground)}',
    '.name{margin:0;font-weight:650}',
    '.row{display:flex;gap:8px;white-space:nowrap;overflow:hidden}',
    '.cut{text-overflow:ellipsis;overflow:hidden}',
    '.rate{margin:6px 0 0;font-size:20px;font-weight:700;color:var(--primary)}',
    '.fee{margin:4px 0 0;color:var(--muted-foreground);font-size:12px}',
    '.changed{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}',
    '.note{margin:0;font-size:12px;color:var(--muted-foreground)}',
    '</style></head><body><div class="pair">',
    '<section data-mockup="before"><h2>Before</h2><div class="phone">',
    '<div class="card"><p class="name">Easy Saver</p><p class="row"><span class="cut">Annual rate 4.20% AER variable</span></p><p class="fee">No monthly fee</p></div>',
    '</div><p class="note">The rate is cut off at phone width.</p></section>',
    '<section data-mockup="after"><h2>After</h2><div class="phone">',
    '<div class="card"><p class="name">Easy Saver</p><p class="rate changed">4.20% AER</p><p class="fee">Annual rate, variable</p><p class="fee">No monthly fee</p></div>',
    '</div><p class="note">The rate has its own line and is always shown in full.</p></section>',
    '</div></body></html>',
  ].join('\n'),
};

export function wantsActivity(text: string) {
  return /\b(what was done|who worked on)\b/i.test(text);
}

function daysAgo(now: Date, days: number, hour: number, minute = 0) {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export function activitySample(now = new Date()): WorkActivity {
  const since = new Date(now);
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);
  const all: WorkActivity['rows'] = [
    { person: 'Anna Clarke', at: daysAgo(now, 6, 9, 40), what: 'Card layout for narrow screens', size: 'M' },
    { person: 'Rogo', at: daysAgo(now, 5, 11, 5), what: 'Show the full rate on narrow cards', size: 'L', request: 'RQ-128', requestedBy: 'Anna Clarke' },
    { person: 'Ben Okafor', at: daysAgo(now, 5, 15, 20), what: 'Fix the fee rounding', size: 'S' },
    { person: 'Anna Clarke', at: daysAgo(now, 3, 10, 0), what: 'Spanish labels for the detail view', size: 'M' },
    { person: 'Rogo', at: daysAgo(now, 2, 14, 30), what: 'Remember the products chosen for compare', size: 'M', request: 'RQ-125', requestedBy: 'Ben Okafor' },
    { person: 'Ben Okafor', at: daysAgo(now, 1, 16, 45), what: 'Mapping checks for deposits', size: 'L' },
    { person: 'Anna Clarke', at: daysAgo(now, 0, 8, 15), what: 'Typo in the compare heading', size: 'S' },
  ];
  const rows = all.filter(row => Date.parse(row.at) <= now.getTime());
  const people = [...new Set(rows.map(row => row.person))];
  const totals = people.map(person => {
    const own = rows.filter(row => row.person === person);
    return { person, changes: own.length, S: own.filter(row => row.size === 'S').length, M: own.filter(row => row.size === 'M').length, L: own.filter(row => row.size === 'L').length };
  }).sort((a, b) => b.changes - a.changes);
  return { title: 'This week', since: since.toISOString(), until: now.toISOString(), rows, totals, cut: 0 };
}

export const commands = ['/new', '/find', '/status', '/area', '/edit'];

type Context = {
  areas: Suggestion['areas'];
  subjectAreas: Suggestion['areas'];
  drafts: { proposal: Proposal; effect: Suggestion }[];
  id: () => string;
};

function say(text: string): Cue[] {
  return [{ state: 'Waiting for you', message: { author: 'Agent', text } }];
}

function titleOf(text: string) {
  const line = text.split(/\r?\n/)[0]!.replace(/\s+/g, ' ').trim();
  const cut = line.length > 80 ? line.slice(0, 80).replace(/\s+\S*$/, '') : line;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}

function draft(context: Context, text: string): Cue[] {
  const title = titleOf(text);
  const parts = [{ title, waitsFor: [] }];
  return [{
    state: 'Waiting for you',
    proposal: { id: context.id(), parts, summary: title, reason: text, status: 'pending', canUndo: false },
    effect: { kind: 'Request', title, text, areas: context.subjectAreas, files: [], parts },
  }];
}

function area(context: Context, name: string): Cue[] {
  const names = context.areas.map(item => item.name).join(', ');
  if (!name) return say(context.areas.length ? 'Which area? Your areas are ' + names + '.' : 'This place has no areas yet.');
  const wanted = name.toLowerCase();
  const match = context.areas.find(item => item.name.toLowerCase() === wanted)
    ?? context.areas.find(item => item.name.toLowerCase().includes(wanted));
  if (!match) {
    return say('No area is called “' + name + '”.' + (context.areas.length ? ' Your areas are ' + names + '.' : ''));
  }
  return say('Looking at ' + match.name + '. Ask me about its requests, or send /new to propose a change there.');
}

function edit(context: Context, text: string): Cue[] {
  const wanted = text.toLowerCase();
  const found = context.drafts
    .filter(({ proposal }) => wanted.startsWith(proposal.summary.toLowerCase()))
    .toSorted((a, b) => b.proposal.summary.length - a.proposal.summary.length)[0];
  if (!found) {
    const titles = context.drafts.map(({ proposal }) => '“' + proposal.summary + '”').join(', ');
    return say('Which request should I change? Send /edit with its title and the change'
      + (titles ? ': ' + titles + '.' : '.'));
  }
  const { proposal, effect } = found;
  const reason = text.slice(proposal.summary.length).replace(/^[\s:\u2013\u2014-]+/, '').trim();
  if (!reason) return say('What should change in “' + proposal.summary + '”?');
  return [{
    state: 'Waiting for you',
    proposal: { ...proposal, id: context.id(), reason, status: 'pending', canUndo: false },
    effect: { ...effect, text: reason },
  }];
}

export function command(text: string, context: Context): Cue[] | undefined {
  const match = /^\/(\w+)(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!match) return undefined;
  const word = match[1]!.toLowerCase();
  const value = (match[2] ?? '').trim();
  if (word === 'new') return value ? draft(context, value) : say('What should the new request do? Send /new with a short description.');
  if (word === 'area') return area(context, value);
  if (word === 'edit') return edit(context, value);
  if (word === 'find') return say(value ? 'Type “' + value + '” in the work list’s filter to find matching requests.' : 'What should I look for?');
  if (word === 'status') return say('Open a request from the work list to see where it stands, or name it here.');
  return say('I know these commands: ' + commands.join(' ') + '.');
}
