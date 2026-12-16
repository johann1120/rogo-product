import { useRef, useState, type SubmitEvent } from 'react';
import { pageError, type Result } from '@/shared/primitives/errors';
import { Switch } from '@/shared/ui/controls';
import type { AreaChange } from '../core/ports/area-writes';
import type { Area, Tree } from '../core/ports/areas';
import { canMoveTo, maxAreaName } from '../core/services/area-change';

export type ChangeAction = (change: AreaChange) => Promise<Result<void>>;
export type Selection = { kind: 'add'; area: Area | null } | { kind: 'edit'; area: Area };

type Props = {
  selection: Selection;
  tree: Tree;
  pending: boolean;
  setPending: (busy: boolean) => void;
  changeAction: ChangeAction;
  close: (message?: string) => void;
};

const saved = { add: 'Area added.', rename: 'Area renamed.', move: 'Area moved.', archive: 'Area archived.' };

export function AreaEditor({ selection, tree, pending, setPending, changeAction, close }: Props) {
  const [mode, setMode] = useState<'rename' | 'move' | 'archive'>('rename');
  const [error, setError] = useState('');
  const operation = useRef<string | null>(null);
  const kind = selection.kind === 'add' ? 'add' : mode;
  const name = selection.area?.name;
  const parents = selection.kind === 'edit'
    ? tree.areas.filter(parent => canMoveTo(selection.area, parent, tree)) : [];
  const root = selection.kind === 'edit' && canMoveTo(selection.area, null, tree);
  const names = new Map(tree.areas.map(area => [area.id, area.name]));

  function draft() {
    operation.current = null;
    setError('');
  }

  function command(data: FormData): AreaChange {
    const operationId = operation.current ??= crypto.randomUUID();
    const version = selection.area?.version ?? 0;
    if (selection.kind === 'add') {
      return { operationId, version, kind: 'add', parentId: selection.area?.id ?? null, name: String(data.get('name')) };
    }
    const id = selection.area.id;
    if (mode === 'move') return { operationId, version, kind: mode, id, parentId: String(data.get('parent')) || null };
    if (mode === 'rename') return { operationId, version, kind: mode, id, name: String(data.get('name')) };
    return { operationId, version, kind: mode, id };
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const change = command(new FormData(event.currentTarget));
    setPending(true);
    try {
      const result = await changeAction(change);
      if (result.error) setError(result.error.message);
      else close(saved[kind]);
    } catch (cause) {
      setError(pageError(cause).message);
    } finally {
      setPending(false);
    }
  }

  return <form className="area-editor" onSubmit={submit} onChange={draft}
    onKeyDown={event => { if (event.key === 'Escape' && !pending) close(); }}>
    <fieldset disabled={pending}>
      <legend>{selection.kind === 'edit' ? name : name ? 'Add an area under ' + name : 'Add an area'}</legend>
      {selection.kind === 'edit' && <Switch label="Change area" value={mode}
        options={[{ value: 'rename', label: 'Rename' }, { value: 'move', label: 'Move' }, { value: 'archive', label: 'Archive' }]}
        onChange={value => { draft(); setMode(value); }} />}
      {(kind === 'add' || kind === 'rename') && <label>Area name
        <input name="name" required maxLength={maxAreaName} pattern=".*\S.*" autoFocus defaultValue={kind === 'rename' ? name : ''} />
      </label>}
      {kind === 'move' && (parents.length || root ? <label>Move under
        <select name="parent">
          {root && <option value="">Top level</option>}
          {parents.map(parent => <option key={parent.id} value={parent.id}>
            {[...parent.ancestors, parent.id].map(id => names.get(id)).join(' / ')}
          </option>)}
        </select>
      </label> : <p>No other area can contain {name}.</p>)}
      {kind === 'archive' && <p>Archive {name} and its subareas? They’ll disappear from Work and new requests.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="area-actions">
        <button className="primary" disabled={kind === 'move' && !root && !parents.length}>
          {kind === 'add' ? 'Add area' : kind === 'archive' ? 'Archive area' : 'Save changes'}
        </button>
        <button className="text-action" type="button" onClick={() => close()}>Cancel</button>
      </div>
    </fieldset>
  </form>;
}
