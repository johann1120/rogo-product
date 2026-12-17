import { isId, validateAnswers } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Assistant, Reply, Subject, Turn } from '../ports/assistant';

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

export function field(value: unknown, limit = 200): asserts value is string {
  if (!isId(value, limit)) throw new SiteError('INVALID');
}

export function validateHistory(id: string, after: number) {
  field(id);
  if (!Number.isSafeInteger(after) || after < 0) throw new SiteError('INVALID');
}

export type Command = 'send' | 'answer' | 'close' | 'accept' | 'dismiss' | 'undo';

export async function respondTo(assistant: Assistant, op: string, id: string, command: Command, value: string | Reply) {
  field(op, 128);
  field(id);
  if (!['send', 'answer', 'close', 'accept', 'dismiss', 'undo'].includes(command)) throw new SiteError('INVALID');
  if (command === 'close') return assistant.close(op, id);
  if (command === 'answer') {
    validateReply(value);
    return assistant.answer(op, id, value);
  }
  field(value, command === 'send' ? maxMessage : 200);
  return assistant[command](op, id, value);
}
