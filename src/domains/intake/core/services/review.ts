import type { Review, ReviewChange, ReviewDecision, ReviewVerdict } from '../ports/intake';

export function statusLine({ state, version }: Pick<Review, 'state' | 'version'>): string {
  switch (state) {
    case 'reading': return 'The analyst is reading the code.';
    case 'questions': return 'Questions are waiting for answers.';
    case 'drafting': return version ? 'Draft ' + version.number + ', still being written.' : 'The first draft is being written.';
    case 'revising': return 'Being updated after new answers or comments.';
    case 'submitted': return 'Submitted, ready for review.';
    case 'approving': return 'Approved. The work is being set up.';
    case 'approved': return 'Approved.';
    case 'closed': return 'Closed without starting work.';
    case 'failed': return 'The analysis stopped before it finished.';
  }
}

const verdicts: Record<ReviewVerdict['outcome'], string> = {
  proceed: 'Ready to go ahead',
  needs_epic: 'Bigger than one change',
  duplicate_of: 'Already asked for',
  reject: 'Not recommended',
  defer: 'Not now',
};

export function verdictWords({ outcome, duplicateOf }: ReviewVerdict): string {
  return outcome === 'duplicate_of' && duplicateOf ? verdicts[outcome] + ' in ' + duplicateOf : verdicts[outcome];
}

const sources: Record<ReviewDecision['source'], string> = {
  you: 'You', code: 'From the code', assumed: 'Assumed', carried: 'Carried',
};

export function sourceWords(source: ReviewDecision['source']): string {
  return sources[source];
}

export function changeWords({ by, question }: ReviewChange): string {
  switch (by) {
    case 'needs': return 'Needs you';
    case 'delivery': return 'With the delivery team';
    case 'answer': return question ? 'Changed by the answer to ' + question : 'Changed by an answer';
    case 'comment': return 'Changed by a comment';
    case 'analyst': return 'Changed by the analyst';
  }
}

export function stepState(index: number, current: number): 'done' | 'current' | 'ahead' {
  return index < current ? 'done' : index === current ? 'current' : 'ahead';
}
