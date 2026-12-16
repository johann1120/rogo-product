import { SiteError } from '@/shared/primitives/errors';
import type { Draft, Upload } from '../ports/writes';

export const maxBytes = 2 * 1024 * 1024;
export const fileTypes = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain'];

export const kinds = {
  Request: { label: 'What would you like to change?', expected: false },
  Bug: { label: 'What happened?', expected: true },
  Idea: { label: 'How would it help?', expected: false },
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
    kind, title: text(input.title, 160), text: text(input.text), projectId: text(input.projectId, 150),
    areas: input.areas.map(id => text(id, 150)),
    expected: kinds[kind].expected ? text(input.expected) : undefined,
  };
}

export function validateFile(file: Upload) {
  if (!file || !fileTypes.includes(file.contentType) || !(file.data instanceof Uint8Array)
    || !file.data.length || file.data.length > maxBytes || /[\\/\r\n]/.test(text(file.name, 200))) {
    throw new SiteError('INVALID');
  }
  return file;
}
