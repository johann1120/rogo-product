'use server';

import { attempt, SiteError } from '@/shared/primitives/errors';
import type { Draft } from '@/domains/work-items/core/ports/writes';
import { maxBytes, text, validateDraft, validateFile } from '@/domains/work-items/core/services/validation';
import { resolvePlace } from './resolve';

export async function create(key: string, operation: string, input: Draft) {
  return attempt(async () => {
    const draft = validateDraft(input);
    return (await resolvePlace(text(key, 300))).writes.create(text(operation, 128), draft);
  });
}

export async function similar(key: string, project: string, query: string) {
  return attempt(async () => {
    const { place, work } = await resolvePlace(text(key, 300));
    if (!place.projects.some(p => p.projectId === project)) throw new SiteError('NOT_FOUND');
    return work.similar(text(query, 2000), project);
  });
}

export async function note(key: string, id: string, operation: string, body: string) {
  return attempt(async () => (await resolvePlace(text(key, 300))).writes.note(text(operation, 128), text(id, 200), text(body)));
}

export async function attach(key: string, id: string, operation: string, file: File) {
  return attempt(async () => {
    if (!(file instanceof File) || file.size > maxBytes) throw new SiteError('INVALID');
    const upload = validateFile({ name: file.name, contentType: file.type, data: new Uint8Array(await file.arrayBuffer()) });
    return (await resolvePlace(text(key, 300))).writes.attach(text(operation, 128), text(id, 200), upload);
  });
}
