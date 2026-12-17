'use client';

import { useRef, useState } from 'react';
import type { Result } from '@/shared/primitives/errors';
import type { Area } from '../../../areas/core/ports/areas';
import type { Edit } from '../../core/ports/writes';
import { areaPath } from '../../core/services/areas';
import './edit.css';

type Props = {
  initial: Edit;
  areas: Area[];
  saveAction: (operation: string, change: Edit) => Promise<Result<void>>;
  reload?: () => void;
};

export function EditRequest({ initial, areas, saveAction, reload = () => location.reload() }: Props) {
  const [draft, setDraft] = useState<Edit>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef<{ payload: string; id: string } | null>(null);
  if (!draft) return <button className="edit-open" onClick={() => {
    setError('');
    setDraft(initial);
  }}>Edit request</button>;
  return <form className="editor request-editor" aria-label="Edit request" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const change = { version: draft.version, title: String(data.get('title')), text: String(data.get('text')),
      areas: data.getAll('area').map(String) };
    const payload = JSON.stringify(change);
    if (operation.current?.payload !== payload) operation.current = { payload, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const result = await saveAction(operation.current.id, change);
      if (result.error) setError(result.error.message);
      else reload();
    } catch {
      setError('Couldn’t save your changes. Try again.');
    } finally {
      setBusy(false);
    }
  }}>
    <label>Title<input required maxLength={255} name="title" defaultValue={draft.title} /></label>
    <label>Description<textarea required maxLength={20000} name="text" rows={5} defaultValue={draft.text} /></label>
    {areas.length > 0 && <details>
      <summary>Areas</summary>
      {areas.map(area => <label key={area.id} className="edit-area">
        <input type="checkbox" name="area" value={area.id} defaultChecked={draft.areas.includes(area.id)} />
        {areaPath(areas, area.id).join(' / ')}
      </label>)}
    </details>}
    {error && <p role="alert">{error}</p>}
    <div className="edit-actions">
      <button disabled={busy} className="primary">{busy ? 'Saving…' : 'Save changes'}</button>
      <button disabled={busy} type="button" onClick={() => setDraft(undefined)}>Cancel</button>
    </div>
  </form>;
}
