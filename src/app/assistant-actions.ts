'use server';

import { maxMessage, validateReply, validateSubject } from '@/domains/assistant/core/services/conversation';
import type { Subject, Reply } from '@/domains/assistant/core/ports/assistant';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { resolvePlace } from './resolve';

function field(value: unknown, limit = 200): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new SiteError('INVALID');
}

async function port(key: string) {
  field(key);
  return (await resolvePlace(key)).assistant;
}

export async function conversations(key: string) {
  return attempt(async () => (await port(key)).list());
}

export async function openThread(key: string, op: string, subject: Subject) {
  return attempt(async () => {
    field(op, 128);
    validateSubject(subject);
    return (await port(key)).open(op, { kind: subject.kind, id: subject.id });
  });
}

export async function history(key: string, id: string, after: number) {
  return attempt(async () => {
    field(id);
    if (!Number.isSafeInteger(after) || after < 0) throw new SiteError('INVALID');
    return (await port(key)).events(id, after);
  });
}

export async function respond(key: string, op: string, id: string,
  command: 'send' | 'answer' | 'close' | 'accept' | 'dismiss' | 'undo', value: string | Reply) {
  return attempt(async () => {
    field(op, 128);
    field(id);
    if (!['send', 'answer', 'close', 'accept', 'dismiss', 'undo'].includes(command)) throw new SiteError('INVALID');
    const assistant = await port(key);
    if (command === 'close') return assistant.close(op, id);
    if (command === 'answer') {
      validateReply(value);
      return assistant.answer(op, id, value);
    }
    field(value, command === 'send' ? maxMessage : 200);
    return assistant[command](op, id, value);
  });
}
