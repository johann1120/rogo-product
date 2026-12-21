'use server';

import { attempt, SiteError } from '@/shared/primitives/errors';
import type { Draft, Edit } from '@/domains/work-items/core/ports/writes';
import { CONTROLS, type ControlName } from '@/domains/work-items/core/ports/controls';
import { validateUploadSize, text, validateDraft, validateEdit, validateFile } from '@/domains/work-items/core/services/validation';
import { resolvePlace } from './resolve';

export async function create(key: string, operation: string, input: Draft) {
  return attempt(async () => {
    const draft = validateDraft(input);
    return (await resolvePlace(text(key, 300))).writes.create(text(operation, 128), draft);
  });
}

export async function edit(key: string, id: string, operation: string, input: Edit) {
  return attempt(async () => {
    const change = validateEdit(input);
    await (await resolvePlace(text(key, 300))).writes.edit(text(operation, 128), text(id, 200), change);
  });
}

export async function similar(key: string, query: string) {
  return attempt(async () => {
    const { work } = await resolvePlace(text(key, 300));
    return work.similar(text(query, 2000));
  });
}

export async function note(key: string, id: string, operation: string, body: string) {
  return attempt(async () => (await resolvePlace(text(key, 300))).writes.note(text(operation, 128), text(id, 200), text(body)));
}

export async function attach(key: string, id: string, operation: string, file: File) {
  return attempt(async () => {
    if (!(file instanceof File)) throw new SiteError('INVALID');
    validateUploadSize(file.size);
    const upload = validateFile({ name: file.name, contentType: file.type, data: new Uint8Array(await file.arrayBuffer()) });
    return (await resolvePlace(text(key, 300))).writes.attach(text(operation, 128), text(id, 200), upload);
  });
}

export async function control(key: string, id: string, operation: string, name: ControlName, version: string) {
  return attempt(async () => {
    if (!CONTROLS.includes(name)) throw new SiteError('INVALID');
    const { controls } = await resolvePlace(text(key, 300));
    return controls.act(text(operation, 128), text(id, 200), name, text(version, 128));
  });
}
