import { createHash } from 'node:crypto';
import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Draft, Upload, WorkWrites, Files } from '../core/ports/writes';
import { validateDraft, validateFile, text } from '../core/services/validation';
import type { RecordItem } from './sample';

type Options = {
  person: { id: string; name: string };
  can: { canCreate: boolean; canAddNotes: boolean; canAddFiles: boolean };
  projects: string[];
  validArea: (id: string) => boolean;
  items: RecordItem[];
  files: Map<string, Uint8Array<ArrayBuffer>>;
  number: () => number;
  once: Once;
  created: (item: RecordItem) => void;
  changed: (item: RecordItem) => void;
  removed: (item: RecordItem) => void;
};

export function sampleWrites(options: Options) {
  const { can, items, projects, once, files, person, changed } = options;
  function target(id: string) {
    const item = items.find(item => item.id === id && projects.includes(item.projectId));
    if (!item) throw new SiteError('NOT_FOUND');
    return item;
  }
  function attach(item: RecordItem, { name, contentType, data }: Upload) {
    const file = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), name, contentType, bytes: data.length };
    files.set(file.id, data.slice());
    item.files.push(file);
    return file;
  }

  function authorize(input: Draft) {
    const draft = validateDraft(input);
    if (!projects.includes(draft.projectId)) throw new SiteError('NOT_FOUND');
    if (!can.canCreate) throw new SiteError('NOT_ALLOWED');
    return draft;
  }

  function insert(draft: Draft, attachments: Upload[] = []) {
    if (attachments.length && !can.canAddFiles) throw new SiteError('NOT_ALLOWED');
    if (!draft.areas.every(options.validArea)) throw new SiteError('INVALID');
    const item: RecordItem = {
      ...draft, areas: draft.kind === 'Idea' ? [] : draft.areas, id: crypto.randomUUID(), number: draft.kind === 'Idea' ? null : 'RQ-' + options.number(),
      creator: person, asked: new Date().toISOString().slice(0, 10), files: [], notes: [],
    };
    for (const file of attachments) attach(item, file);
    items.unshift(item);
    options.created(item);
    return item.id;
  }

  function remove(id: string) {
    const item = target(id);
    if (!can.canCreate || item.kind !== 'Idea' || item.creator?.id !== person.id || item.notes.length) {
      throw new SiteError('NOT_ALLOWED');
    }
    for (const file of item.files) files.delete(file.id);
    items.splice(items.indexOf(item), 1);
    options.removed(item);
  }

  const writes: WorkWrites = {
    async create(operationId, input) {
      const draft = authorize(input);
      return once(operationId, 'create', draft.projectId, input, () => insert(draft));
    },
    async note(operationId, id, body) {
      const item = target(id);
      if (!can.canAddNotes) throw new SiteError('NOT_ALLOWED');
      return once(operationId, 'note', id, body, () => {
        const note = { id: crypto.randomUUID(), text: text(body), createdAt: new Date().toISOString(),
          createdBy: { ...person, me: true } };
        item.notes.push(note);
        changed(item);
        return note;
      });
    },
    async attach(operationId, id, input) {
      const item = target(id);
      if (!can.canAddFiles) throw new SiteError('NOT_ALLOWED');
      const { name, contentType, data } = validateFile(input);
      const digest = createHash('sha256').update(data).digest('hex');
      return once(operationId, 'attach', id, { name, contentType, digest }, () => {
        const file = attach(item, input);
        changed(item);
        return file;
      });
    },
  };
  const reader: Files = {
    async read(id, fileId) {
      const metadata = target(id).files.find(file => file.id === fileId);
      const stored = files.get(fileId);
      if (!metadata || !stored) throw new SiteError('NOT_FOUND');
      return { name: metadata.name, contentType: metadata.contentType, data: stored.slice() };
    },
  };
  return { writes, files: reader, insert: (input: Draft, files: Upload[]) => insert(authorize(input), files), remove };
}
