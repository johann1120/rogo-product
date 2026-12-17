import { answerLabels, isId, validateAnswers } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Batch, Submission } from '../ports/intake';

export function validateSubmission(input: unknown): asserts input is Submission {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID');
  const { operationId, version, answers } = input as Partial<Submission>;
  if (!isId(operationId) || !isId(version, 80)) throw new SiteError('INVALID');
  validateAnswers(answers, 20);
  if (answers.some(item => item.questionId.length > 80 || (item.choiceId?.length ?? 0) > 40)) throw new SiteError('INVALID');
}

export function checkChoices(batch: Batch, { version, answers }: Submission) {
  if (batch.version !== version) throw new SiteError('INVALID');
  answerLabels(batch.questions, answers);
}

export function questionLead(batch: Batch) {
  return batch.questions.length === 1
    ? 'One question needs your answer.' : batch.questions.length + ' questions need your answers.';
}

export function validateAnswer(key: string, id: string, submission: Submission) {
  if (!isId(key) || !isId(id)) throw new SiteError('INVALID');
  validateSubmission(submission);
}
