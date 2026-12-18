import { isId, validateAnswers } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Assistant, Reply, Subject, Turn, Upload, Viewing } from '../ports/assistant';

export const maxMessage = 4000;
export const maxViewing = 3;
export const maxMessageFiles = 10;
export const maxConversationFile = 10 * 1024 * 1024;
export const conversationFileTypes = [
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf',
  'text/plain', 'text/markdown', 'text/csv', 'application/json',
];

export function validateViewing(input: unknown): Viewing[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > maxViewing) throw new SiteError('INVALID');
  return input.map(entry => {
    const { kind, id } = (entry ?? {}) as Partial<Viewing>;
    if ((kind !== 'area' && kind !== 'request') || !isId(id, 100)) throw new SiteError('INVALID');
    return { kind, id };
  });
}

export function validateFileIds(input: unknown): string[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > maxMessageFiles || !input.every(id => isId(id, 100))) {
    throw new SiteError('INVALID');
  }
  return [...new Set(input as string[])];
}

export function validateConversationUpload(file: Upload): Upload {
  if (!file || !conversationFileTypes.includes(file.contentType) || !(file.data instanceof Uint8Array)
    || !isId(file.name, 200) || /[\\/\r\n]/.test(file.name)) {
    throw new SiteError('INVALID');
  }
  if (!file.data.byteLength) throw new SiteError('INVALID');
  if (file.data.byteLength > maxConversationFile) throw new SiteError('INVALID', 'Too large', undefined, 'file_too_large');
  return file;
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

const subjectKinds = new Set(['product', 'area', 'request']);

export function validateSubject(subject: unknown): Subject {
  if (typeof subject !== 'object' || subject === null) throw new SiteError('INVALID');
  const { kind, id } = subject as Record<string, unknown>;
  if (typeof kind !== 'string' || !subjectKinds.has(kind)) throw new SiteError('INVALID');
  field(id);
  return { kind: kind as Subject['kind'], id };
}

export function validateHistory(id: string, after: number) {
  field(id);
  if (!Number.isSafeInteger(after) || after < 0) throw new SiteError('INVALID');
}

export type Command = 'send' | 'answer' | 'accept' | 'dismiss' | 'undo';

export async function respondTo(assistant: Assistant, op: string, id: string, command: Command, value: string | Reply,
  extra: { viewing?: Viewing[]; fileIds?: string[] } = {}) {
  field(op, 128);
  field(id);
  if (!['send', 'answer', 'accept', 'dismiss', 'undo'].includes(command)) throw new SiteError('INVALID');
  if (command === 'answer') {
    validateReply(value);
    return assistant.answer(op, id, value);
  }
  field(value, command === 'send' ? maxMessage : 200);
  if (command === 'send') return assistant.send(op, id, value, validateViewing(extra.viewing), validateFileIds(extra.fileIds));
  return assistant[command](op, id, value);
}
