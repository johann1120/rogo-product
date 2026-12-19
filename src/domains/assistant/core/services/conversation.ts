import { isId, validateAnswers } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Assistant, Priority, Reply, Subject, Thread, Turn, Upload, Viewing } from '../ports/assistant';

export const maxMessage = 4000;
export const maxConversationName = 80;
export const maxConversationQuery = 100;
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

export function validatePriority(input: unknown): Priority | undefined {
  if (input === undefined) return undefined;
  if (input !== 'now' && input !== 'next') throw new SiteError('INVALID');
  return input;
}

export function validateConversationName(input: unknown): string | null {
  if (input === null) return null;
  if (typeof input !== 'string') throw new SiteError('INVALID');
  const name = input.trim();
  if (!name || name.length > maxConversationName || /[\r\n]/.test(name)) throw new SiteError('INVALID');
  return name;
}

export function validateConversationQuery(input: unknown): string | undefined {
  if (input === undefined) return undefined;
  if (typeof input !== 'string') throw new SiteError('INVALID');
  const words = input.trim();
  if (words.length > maxConversationQuery) throw new SiteError('INVALID');
  return words || undefined;
}

export function matchesConversation({ name, title }: Pick<Thread, 'name' | 'title'>, q: string | undefined) {
  if (q === undefined) return true;
  const words = q.toLocaleLowerCase();
  return [name, title].some(text => text?.toLocaleLowerCase().includes(words));
}

export function conversationName({ name, title }: Pick<Thread, 'name' | 'title'>) {
  return name ?? title;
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
  extra: { viewing?: Viewing[]; fileIds?: string[]; priority?: Priority } = {}) {
  field(op, 128);
  field(id);
  if (!['send', 'answer', 'accept', 'dismiss', 'undo'].includes(command)) throw new SiteError('INVALID');
  if (command === 'answer') {
    validateReply(value);
    return assistant.answer(op, id, value);
  }
  field(value, command === 'send' ? maxMessage : 200);
  if (command === 'send') {
    return assistant.send(op, id, value, validateViewing(extra.viewing), validateFileIds(extra.fileIds), validatePriority(extra.priority));
  }
  return assistant[command](op, id, value);
}

export async function stopTurn(assistant: Assistant, id: string) {
  field(id);
  return assistant.stop(id);
}

export async function renameConversation(assistant: Assistant, id: string, name: unknown) {
  field(id);
  return assistant.rename(id, validateConversationName(name));
}

export async function pinConversation(assistant: Assistant, id: string, pinned: unknown) {
  field(id);
  if (typeof pinned !== 'boolean') throw new SiteError('INVALID');
  return assistant.pin(id, pinned);
}

export async function earlierConversations(assistant: Assistant, before: unknown, q: unknown) {
  if (before !== undefined) field(before, 400);
  return assistant.history(before as string | undefined, validateConversationQuery(q));
}
