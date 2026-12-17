'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AreaEditor, type ChangeAction, type Selection } from './area-editor';
import type { Tree } from '../core/ports/areas';
import './area-manager.css';

type Props = {
  tree: Tree;
  changeAction: ChangeAction;
  conversations?: Record<string, ReactNode>;
};

export function AreaManager({ tree, changeAction, conversations }: Props) {
  const [selection, select] = useState<Selection>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const previous = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const active = tree.areas.filter(area => !area.archived);

  function open(choice: Selection, button: HTMLButtonElement) {
    previous.current = button;
    setMessage('');
    select(choice);
  }

  function close(message = '') {
    select(undefined);
    setMessage(message);
  }

  useEffect(() => {
    if (selection || pending || !previous.current) return;
    (previous.current.isConnected ? previous.current : heading.current)?.focus();
    previous.current = null;
  }, [selection, pending]);

  function editor(id: string | null) {
    if (!selection || (selection.area?.id ?? null) !== id) return null;
    return <AreaEditor key={selection.kind} selection={selection} tree={tree} changeAction={changeAction}
      pending={pending} setPending={setPending} close={close} />;
  }

  return <section className="area-manager">
    <div className="area-line">
      <h1 className="title" ref={heading} tabIndex={-1}>Manage areas</h1>
      {tree.canAddRoot && <button className="primary" disabled={pending}
        onClick={event => open({ kind: 'add', area: null }, event.currentTarget)}>Add top-level area</button>}
    </div>
    {editor(null)}
    {message && <p className="area-result" role="status">{message}</p>}
    {!active.length && <p className="muted">No areas yet.</p>}
    <ul aria-label="Areas">{active.map(area =>
      <li key={area.id} className={area.parentId === null ? 'area-root' : undefined}>
        <div className="area-line" style={{ paddingInlineStart: Math.min(area.ancestors.length, 5) * 16 }}>
          <span className="area-name">{area.name}</span>
          <div className="area-actions">
            {conversations?.[area.id]}
            {area.canAdd && <button className="text-action" aria-label={'Add area under ' + area.name} disabled={pending}
              onClick={event => open({ kind: 'add', area }, event.currentTarget)}>Add area</button>}
            <button className="text-action" aria-label={'Edit ' + area.name} disabled={pending}
              onClick={event => open({ kind: 'edit', area }, event.currentTarget)}>Edit</button>
          </div>
        </div>
        {editor(area.id)}
      </li>)}
    </ul>
  </section>;
}
