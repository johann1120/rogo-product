'use server';

import {
  type Command, field, respondTo, validateConversationUpload, validateHistory, validateSubject,
} from '@/domains/assistant/core/services/conversation';
import type { Reply, Viewing } from '@/domains/assistant/core/ports/assistant';
import type { ConversationSettings } from '@/domains/work-items/core/ports/settings';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { resolvePlace } from './resolve';

async function resolved(key: string) {
  field(key);
  return resolvePlace(key);
}

async function port(key: string) {
  return (await resolved(key)).assistant;
}

export async function current(key: string) {
  return attempt(async () => (await port(key)).current());
}

export async function start(key: string, subject: unknown) {
  return attempt(async () => (await port(key)).start(validateSubject(subject)));
}

export async function earlier(key: string, before?: string) {
  return attempt(async () => {
    if (before !== undefined) field(before, 400);
    return (await port(key)).history(before);
  });
}

export async function history(key: string, id: string, after: number) {
  return attempt(async () => {
    validateHistory(id, after);
    return (await port(key)).events(id, after);
  });
}

export async function respond(key: string, op: string, id: string,
  command: Command, value: string | Reply, viewing?: Viewing[], fileIds?: string[]) {
  return attempt(async () => respondTo(await port(key), op, id, command, value, { viewing, fileIds }));
}

export async function upload(key: string, form: FormData) {
  return attempt(async () => {
    const file = form.get('file');
    if (!(file instanceof File)) throw new SiteError('INVALID');
    const data = new Uint8Array(await file.arrayBuffer());
    const checked = validateConversationUpload({ name: file.name, contentType: file.type, data });
    return (await port(key)).upload(checked);
  });
}

export async function files(key: string, id: string) {
  return attempt(async () => {
    field(id);
    return (await port(key)).files(id);
  });
}

export async function saveLayout(key: string, value: ConversationSettings) {
  return attempt(async () => (await resolved(key)).layout.save(value));
}
