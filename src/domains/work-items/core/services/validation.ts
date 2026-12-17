import { SiteError } from '@/shared/primitives/errors';
import type { Draft, Edit, Upload } from '../ports/writes';

export const maxBytes = 2 * 1024 * 1024;
export const fileTypes = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain'];

export const kinds = {
  Request: { label: 'What would you like to change?', expected: false },
  Bug: { label: 'What happened?', expected: true },
};

export function text(value: unknown, max = 5000): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new SiteError('INVALID');
  return value.trim();
}

export function validateDraft(input: Draft): Draft {
  if (!input || typeof input.kind !== 'string' || !Object.hasOwn(kinds, input.kind)
    || !Array.isArray(input.areas) || input.areas.length > 20) throw new SiteError('INVALID');
  const { kind } = input;
  return {
    kind, title: text(input.title, 160), text: text(input.text),
    areas: input.areas.map(id => text(id, 150)),
    expected: kinds[kind].expected ? text(input.expected) : undefined,
  };
}

export function validateEdit(input: Edit): Edit {
  if (!input || !Array.isArray(input.areas) || input.areas.length > 20) throw new SiteError('INVALID');
  return { version: text(input.version, 128), title: text(input.title, 255), text: text(input.text, 20000),
    areas: [...new Set(input.areas.map(id => text(id, 150)))] };
}

export function validateFile(file: Upload) {
  if (!file || !fileTypes.includes(file.contentType) || !(file.data instanceof Uint8Array)
    || /[\\/\r\n]/.test(text(file.name, 200))) {
    throw new SiteError('INVALID');
  }
  validateUploadSize(file.data.length);
  return file;
}

export function validateUploadSize(size: number) {
  if (!size || size > maxBytes) throw new SiteError('INVALID');
}
