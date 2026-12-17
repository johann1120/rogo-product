import { createHash } from 'node:crypto';
import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Draft, Upload, WorkWrites, Files } from '../core/ports/writes';
import { validateDraft, validateEdit, validateFile, text } from '../core/services/validation';
import type { RecordItem } from './sample';

type Options = {
  person: { id: string; name: string };
  can: { canCreate: boolean; canAddNotes: boolean; canAddFiles: boolean };
  editable: (id: string) => boolean;
  validArea: (id: string) => boolean;
  items: RecordItem[];
  files: Map<string, Uint8Array<ArrayBuffer>>;
  number: () => number;
  once: Once;
  created: (item: RecordItem, parts?: { title: string; waitsFor: string[] }[]) => void;
  changed: (item: RecordItem) => void;
  removed: (item: RecordItem) => void;
};

export function sampleWrites(options: Options) {
  const { can, items, once, files, person, changed } = options;
  function target(id: string) {
    const item = items.find(item => item.id === id);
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
    if (!can.canCreate) throw new SiteError('NOT_ALLOWED');
    return draft;
  }

  function insert(draft: Draft, attachments: Upload[] = [], parts?: { title: string; waitsFor: string[] }[]) {
    if (attachments.length && !can.canAddFiles) throw new SiteError('NOT_ALLOWED');
    if (!draft.areas.every(options.validArea)) throw new SiteError('INVALID');
    const item: RecordItem = {
      ...draft, version: '1', id: crypto.randomUUID(), number: 'RQ-' + options.number(),
      creator: person, asked: new Date().toISOString().slice(0, 10), files: [], notes: [],
      projectIds: [], functionalAreas: [],
    };
    for (const file of attachments) attach(item, file);
    items.unshift(item);
    options.created(item, parts);
    return item.id;
  }

  function remove(id: string) {
    const item = target(id);
    if (!can.canCreate || item.creator?.id !== person.id || item.notes.length) {
      throw new SiteError('NOT_ALLOWED');
    }
    for (const file of item.files) files.delete(file.id);
    items.splice(items.indexOf(item), 1);
    options.removed(item);
  }

  const writes: WorkWrites = {
    async create(operationId, input) {
      const draft = authorize(input);
      return once(operationId, 'create', '', input, () => insert(draft));
    },
    async edit(operationId, id, input) {
      const item = target(id);
      if (!can.canCreate) throw new SiteError('NOT_ALLOWED');
      const edit = validateEdit(input);
      return once(operationId, 'edit', id, edit, () => {
        if (edit.version !== item.version) throw new SiteError('INVALID', undefined, undefined, 'stale_version');
        if (!options.editable(id) || !edit.areas.every(options.validArea)) throw new SiteError('INVALID');
        Object.assign(item, edit, { version: crypto.randomUUID() });
        changed(item);
      });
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
  return { writes, files: reader, insert: (input: Draft, files: Upload[], parts?: { title: string; waitsFor: string[] }[]) => insert(authorize(input), files, parts), remove };
}
