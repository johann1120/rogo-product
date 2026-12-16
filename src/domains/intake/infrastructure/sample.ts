import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Batch, Intake, Submission } from '../core/ports/intake';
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
