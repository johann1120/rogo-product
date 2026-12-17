import type { Proposal, ProposalPart, Thread, Turn } from '../core/ports/assistant';

export type Suggestion = {
  kind: 'Request';
  title: string;
  text: string;
  areas: { id: string; name: string }[];
  files: string[];
  parts?: ProposalPart[];
};

export type Cue = Omit<Turn, 'sequence'> & { state: Thread['state']; effect?: Suggestion };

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

export function exported() {
  const rows = [
    ['Request', 'Title', 'Status'],
    ['RQ-142', 'Show the full rate on narrow cards', 'In progress'],
    ['RQ-133', 'Explain the annual fee', 'Waiting for you'],
    ['RQ-101', 'Round the rate to two decimals', 'Done'],
  ];
  return { name: 'Requests', content: rows.map(row => row.join(',')).join('\r\n') + '\r\n' };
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
