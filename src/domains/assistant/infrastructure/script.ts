import type { Thread, Turn } from '../core/ports/assistant';

export type Suggestion = {
  kind: 'Idea' | 'Request';
  title: string;
  text: string;
  areas: { id: string; name: string }[];
  files: string[];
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

export function suggest(choice: string, areas: Suggestion['areas'], idea: string, request: string): Cue[] {
  const details = choice === choices[0]!.label ? 'annual rate' : 'annual rate and fees';
  function propose(id: string, kind: Suggestion['kind'], title: string, text: string): Cue {
    return {
      state: kind === 'Idea' ? 'Working' : 'Waiting for you',
      proposal: { id, summary: title, reason: text, status: 'pending', canUndo: false,
        ...(kind === 'Idea' && { before: 'Narrow cards are hard to check.', after: 'You can check a phone preview.' }) },
      effect: { kind, title, text, areas, files: ['before.svg', 'after.svg'] },
    };
  }
  return [
    {
      state: 'Working',
      message: { author: 'Agent', text: 'Here’s how the card could look with the full rate on its own line.' },
      images: [{ fileId: 'before', label: 'Before' }, { fileId: 'after', label: 'After' }],
    },
    propose(idea, 'Idea', 'Preview cards at phone width',
      'Let people preview a narrow savings card to check the ' + details + ' before publishing.'),
    propose(request, 'Request', 'Show the full rate on narrow cards',
      'Keep the ' + details + ' visible on narrow savings cards. Give the rate its own line.'),
  ];
}
