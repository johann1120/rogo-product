'use server';

import { type Command, field, respondTo, validateHistory, validateSubject } from '@/domains/assistant/core/services/conversation';
import type { Subject, Reply } from '@/domains/assistant/core/ports/assistant';
import { attempt } from '@/shared/primitives/errors';
import { resolvePlace } from './resolve';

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
    validateHistory(id, after);
    return (await port(key)).events(id, after);
  });
}

export async function respond(key: string, op: string, id: string,
  command: Command, value: string | Reply) {
  return attempt(async () => respondTo(await port(key), op, id, command, value));
}
