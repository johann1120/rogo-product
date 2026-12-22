import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Batch, Intake, Review, Submission } from '../core/ports/intake';
import { checkChoices, validateSubmission } from '../core/services/answers';

type Entry = { batch: Batch; submission?: Submission };

export function createIntakeState() {
  return new Map<string, Entry>([['RQ-133', { batch: {
    version: 'v1',
    questions: [
      { id: 'names', source: 'intake', text: 'Should Spanish apply to product names too, or to labels only?',
        choices: [{ id: 'labels', label: 'Labels only' }, { id: 'both', label: 'Labels and product names' }] },
      { id: 'missing', source: 'delivery', text: 'What should readers see if a translation is missing?',
        choices: [{ id: 'english', label: 'Show the English text' }, { id: 'hide', label: 'Hide that detail' }] },
    ],
  } }]]);
}

const STEPS = ['Reading the code', 'Questions', 'Review', 'Approved'];

function sampleReview(id: string, answered: boolean, canAnswer: boolean): Review {
  return {
    member: { id, title: 'Add Spanish labels to the detail view', number: id },
    steps: STEPS, current: answered ? 2 : 1, state: answered ? 'submitted' : 'questions',
    version: { number: answered ? 3 : 2, submitted: answered },
    verdict: { outcome: 'proceed', reason: ['One change to the detail view covers it.'] },
    understood: [
      'Readers who set Spanish see the detail view labels in Spanish.',
      'Product names stay as the catalog has them unless you say otherwise.',
      'A label with no Spanish text falls back to English.',
    ],
    changeRequests: [{
      key: 'C1', project: 'Studio', title: 'Spanish labels on the detail view',
      requirements: [
        { id: 'R1', title: 'Labels follow the language', from: 'DW1',
          statement: ['Every label on the detail view is shown in the reader’s language.'],
          criteria: [
            { id: 'R1-AC1', text: 'With Spanish set, the rate, fee and term labels read in Spanish.' },
            { id: 'R1-AC2', text: 'With English set, nothing on the detail view changes.' },
          ] },
        { id: 'R2', title: 'A missing translation', from: 'D2',
          statement: ['A label without Spanish text is shown in English.'],
          criteria: [{ id: 'R2-AC1', text: 'A label with no Spanish text shows its English text, never an empty space.' }] },
      ],
      scope: { in: ['Labels on the detail view', 'The language choice already in Settings'],
        out: ['The card list', 'Translating product descriptions'] },
      components: [{ key: 'detail', label: 'Detail view', primary: true }, { key: 'text', label: 'Shared text', primary: false }],
      constraints: [{ constraint: 'English stays the default', why: ['Most readers have no language set.'] }],
    }],
    decisions: [
      { decision: 'Which languages', chosen: 'Spanish only', reason: 'The request names Spanish.', source: 'you' },
      { decision: 'Where label text is kept', chosen: 'With the other shared text', reason: 'The labels already read from there.', source: 'code' },
      { decision: 'A missing translation', chosen: 'Show the English text', reason: 'Nobody said; an empty label would confuse.', source: 'assumed' },
      { decision: 'Language choice', chosen: 'The one in Settings', reason: 'Decided when Settings was built.', source: 'carried' },
    ],
    changes: answered
      ? { 'C1.scope': { by: 'answer', ...(canAnswer && { question: 'Q1' }) }, 'C1.requirements': { by: 'analyst' } }
      : { 'C1.scope': { by: canAnswer ? 'needs' : 'delivery' }, understood: { by: 'analyst' } },
  };
}

export function sampleIntake(
  state: Map<string, Entry>, canAnswer: boolean, exists: (id: string) => boolean,
  once: Once, changed: (id: string) => void,
): Intake & { waiting(id: string): string | undefined } {
  function open(id: string) {
    if (!exists(id)) throw new SiteError('NOT_FOUND');
    const entry = state.get(id);
    return entry?.submission ? undefined : entry;
  }

  return {
    waiting(id) {
      return open(id)?.batch.questions[0]?.text;
    },
    async read(id) {
      const entry = open(id);
      return canAnswer && entry ? structuredClone(entry.batch) : null;
    },
    async review(id) {
      if (!exists(id)) throw new SiteError('NOT_FOUND');
      const entry = state.get(id);
      return entry ? [sampleReview(id, !!entry.submission, canAnswer)] : [];
    },
    async answer(id, submission) {
      const entry = open(id);
      if (!canAnswer) throw new SiteError('NOT_ALLOWED');
      validateSubmission(submission);
      once(submission.operationId, 'intake.answer', id, submission, () => {
        if (!entry) throw new SiteError('INVALID');
        checkChoices(entry.batch, submission);
        entry.submission = structuredClone(submission);
        changed(id);
      });
    },
  };
}
