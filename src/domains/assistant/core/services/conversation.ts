import { isId, validateAnswers } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Reply, Subject, Turn } from '../ports/assistant';

export const maxMessage = 4000;

export function validateSubject(subject: Subject) {
  if (!subject || !['product', 'area', 'request'].includes(subject.kind)
    || typeof subject.id !== 'string' || !subject.id.trim() || subject.id.length > 200) {
    throw new SiteError('INVALID');
  }
}

export function openQuestion(events: Turn[]) {
  const batch = events.findLast(event => event.question)?.question;
  if (!batch || events.some(event => event.answered?.id === batch.id && event.answered.complete)) return undefined;
  return batch;
}

export function validateReply(input: unknown): asserts input is Reply {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID');
  const { questionId, answers } = input as Partial<Reply>;
  if (!isId(questionId)) throw new SiteError('INVALID');
  validateAnswers(answers, 10);
}
