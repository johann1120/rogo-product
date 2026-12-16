'use client';

import { useRef, useState } from 'react';
import type { Attachment, Note } from '../../core/ports/work';
import { fileTypes, maxBytes } from '../../core/services/validation';
import type { Result } from '@/shared/primitives/errors';
import { requestUrl } from '../links';

type Props = {
  place: string;
  id: string;
  notes: Note[];
  files: Attachment[];
  noteAction?: (operation: string, body: string) => Promise<Result<Note>>;
  attachAction?: (operation: string, file: File) => Promise<Result<Attachment>>;
};

export function Updates({ place, id, notes, files, noteAction, attachAction }: Props) {
  const noteId = useRef<string | null>(null);
  const fileId = useRef<string | null>(null);
  const [added, setAdded] = useState<Note[]>([]);
  const [uploaded, setUploaded] = useState<Attachment[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const merge = <T extends { id: string }>(saved: T[], local: T[]) =>
    [...saved, ...local.filter(item => !saved.some(entry => entry.id === item.id))];
  const all = merge(notes, added);
  const attachments = merge(files, uploaded);
  async function submit<T>(form: HTMLFormElement, send: () => Promise<Result<T>>, accept: (value: T) => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await send();
      if (result.error) setError(result.error.message);
      else { accept(result.value); form.reset(); }
    } catch {
      setError('Couldn’t save this. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="updates">
    {attachments.length > 0 && <ul aria-label="Attachments" className="attachments">
      {attachments.map(file => <li key={file.id}>{file.bytes
      ? <a key={file.id} className="text-action" href={requestUrl(place, id) + '/files/' + encodeURIComponent(file.id)}>{file.name}</a>
      : file.name}</li>)}
    </ul>}
    {all.length > 0 && <h2>Notes</h2>}
    {all.map(note => <p key={note.id}><strong>{note.createdBy.me ? 'You' : note.createdBy.name}</strong> {note.text}</p>)}
    {noteAction && <form className="editor" onSubmit={e => {
      e.preventDefault();
      const body = String(new FormData(e.currentTarget).get('body'));
      void submit(e.currentTarget, () => noteAction(noteId.current ??= crypto.randomUUID(), body), note => { noteId.current = null; setAdded([...added, note]); });
    }}>
      <label>New note<textarea rows={3} required onChange={() => { noteId.current = null; }} name="body" maxLength={5000} /></label>
      <button className="text-action" disabled={busy}>Add note</button>
    </form>}
    {attachAction && <form className="editor" onSubmit={e => {
      e.preventDefault();
      const file = e.currentTarget.querySelector('input')?.files?.[0];
      if (!(file instanceof File) || !file.size || file.size > maxBytes || !fileTypes.includes(file.type)) {
        setError('Choose a PNG, JPEG, PDF or text file up to 2 MB.');
        return;
      }
      void submit(e.currentTarget, () => attachAction(fileId.current ??= crypto.randomUUID(), file), result => { fileId.current = null; setUploaded([...uploaded, result]); });
    }}>
      <label>PNG, JPEG, PDF or text up to 2 MB<input onChange={() => { fileId.current = null; }} name="file" type="file" accept={fileTypes.join(',')} /></label>
      <button className="text-action" disabled={busy}>Add file</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
