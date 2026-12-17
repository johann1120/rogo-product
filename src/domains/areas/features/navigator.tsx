'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type SubmitEvent } from 'react';
import { pageError, type Result } from '@/shared/primitives/errors';
import { Switch } from '@/shared/ui/controls';
import type { AreaChange } from '../core/ports/area-writes';
import type { Area, Tree } from '../core/ports/areas';
import { canMoveTo, maxAreaName } from '../core/services/area-change';
import { findAreas, outline } from '../core/services/outline';
import { areaLink } from './area-link';
import { AreaPicker } from './area-picker';
import { Icon } from '@/shared/ui/icons';
import './navigator.css';

export type ChangeAction = (change: AreaChange) => Promise<Result<void>>;
export type NavLayout = { open: boolean; width: number };

export const navLayout: NavLayout = { open: true, width: 260 };
export const navWidth = { min: 160, max: 960, step: 16 };

export function clampWidth(width: number) {
  return Math.max(navWidth.min, Math.min(navWidth.max, Math.round(width)));
}

export type NavigatorProps = {
  place: string;
  tree: Tree;
  selected: string | null;
  canManage: boolean;
  changeAction?: ChangeAction;
  open?: boolean;
  width?: number;
  onLayout?: (next: NavLayout) => void;
};

type Selection = { kind: 'add'; area: Area | null } | { kind: 'edit'; area: Area };

export function Navigator({ place, tree, selected, canManage, changeAction, open, width, onLayout }: NavigatorProps) {
  const given = { open: open ?? navLayout.open, width: clampWidth(width ?? navLayout.width) };
  const [layout, setLayout] = useState(given);
  const [seen, setSeen] = useState(given);
  if (given.open !== seen.open || given.width !== seen.width) {
    setSeen(given);
    setLayout(given);
  }
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [selection, select] = useState<Selection>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const previous = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const collapse = useRef<HTMLButtonElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef<'rail' | 'panel' | 'drawer' | null>(null);
  const drag = useRef<{ x: number; width: number; now: number } | null>(null);
  const manage = canManage && !!changeAction;
  const rows = outline(tree);
  const finding = !!query.trim();
  const shown = finding ? findAreas(rows, query)
    : rows.filter(row => !row.area.ancestors.some(id => folded.has(id)));

  function commit(next: NavLayout) {
    setLayout(next);
    onLayout?.(next);
  }

  function toggle(next: boolean) {
    moveFocus.current = next ? 'panel' : 'rail';
    commit({ ...layout, open: next });
  }

  function closeDrawer() {
    moveFocus.current = 'drawer';
    setDrawer(false);
  }

  useEffect(() => {
    const target = moveFocus.current;
    moveFocus.current = null;
    if (target === 'rail') expand.current?.focus();
    if (target === 'panel') (collapse.current ?? heading.current)?.focus();
    if (target === 'drawer') drawerButton.current?.focus();
  }, [layout.open, drawer]);

  useEffect(() => {
    if (drawer) heading.current?.focus();
  }, [drawer]);

  useEffect(() => {
    if (selection || pending || !previous.current) return;
    (previous.current.isConnected ? previous.current : heading.current)?.focus();
    previous.current = null;
  }, [selection, pending]);

  function edit(choice: Selection, button: HTMLButtonElement) {
    previous.current = button;
    setMessage('');
    if (choice.kind === 'add' && choice.area) unfold(choice.area.id);
    select(choice);
  }

  function done(text = '') {
    select(undefined);
    setMessage(text);
  }

  function unfold(id: string) {
    setFolded(current => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }

  function fold(id: string) {
    setFolded(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function resize(next: number) {
    commit({ ...layout, width: clampWidth(next) });
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, width: layout.width, now: layout.width };
    document.documentElement.classList.add('nav-resizing');
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = drag.current.width + event.clientX - drag.current.x;
    if (next < navWidth.min - 80) {
      const start = drag.current.width;
      drag.current = null;
      document.documentElement.classList.remove('nav-resizing');
      moveFocus.current = 'rail';
      commit({ open: false, width: start });
      return;
    }
    drag.current.now = clampWidth(next);
    setLayout(current => ({ ...current, width: drag.current?.now ?? current.width }));
  }

  function endDrag() {
    const ended = drag.current;
    drag.current = null;
    document.documentElement.classList.remove('nav-resizing');
    if (ended && ended.now !== ended.width) commit({ ...layout, width: ended.now });
  }

  function editor(id: string | null) {
    if (!canManage || !changeAction || !selection || (selection.area?.id ?? null) !== id) return null;
    return <AreaForm key={selection.kind + (selection.area?.id ?? '')} selection={selection} tree={tree}
      changeAction={changeAction} pending={pending} setPending={setPending} close={done} />;
  }

  return <div className="navigator" data-open={layout.open} data-drawer={drawer}>
    <button ref={drawerButton} type="button" className="nav-drawer-button" aria-expanded={drawer} onClick={() => setDrawer(true)}>
      <Icon name="panel" /> Areas
    </button>
    {!layout.open && <div className="nav-rail">
      <button ref={expand} type="button" className="nav-icon" aria-label="Show areas" title="Show areas" onClick={() => toggle(true)}>
        <Icon name="panel" />
      </button>
      <AreaPicker place={place} tree={tree} selected={selected} rail />
    </div>}
    {drawer && <div className="nav-backdrop" aria-hidden="true" onClick={closeDrawer} />}
    {(layout.open || drawer) && <div className="nav-panel" style={{ '--nav-width': layout.width + 'px' } as CSSProperties}
      onKeyDown={event => {
        if (event.key === 'Escape' && drawer && !selection) closeDrawer();
      }}>
      <div className="nav-head">
        <h2 ref={heading} tabIndex={-1}>Areas</h2>
        {manage && tree.canAddRoot && <button type="button" className="nav-icon" aria-label="Add top-level area" title="Add top-level area"
          disabled={pending} onClick={event => edit({ kind: 'add', area: null }, event.currentTarget)}><Icon name="plus" /></button>}
        <button ref={collapse} type="button" className="nav-icon nav-collapse" aria-label="Collapse areas" title="Collapse areas"
          onClick={() => toggle(false)}><Icon name="panel" /></button>
        <button type="button" className="nav-icon nav-close" aria-label="Close areas" onClick={closeDrawer}><Icon name="close" /></button>
      </div>
      <div className="nav-find">
        <Icon name="search" size={14} />
        <input aria-label="Find an area" placeholder="Find an area" value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery(''); } }} />
        {query && <button type="button" className="nav-icon nav-small" aria-label="Clear" onClick={() => setQuery('')}>
          <Icon name="close" size={13} />
        </button>}
      </div>
      {editor(null)}
      {message && <p className="nav-message" role="status">{message}</p>}
      <nav aria-label="Areas" className="nav-scroll">
        <ul className="nav-tree">
          <li>
            <div className="nav-row nav-all" data-current={selected === null}>
              <span className="nav-fold" aria-hidden="true"><Icon name="list" size={13} /></span>
              <a className="nav-link" href={areaLink(place, null)} aria-current={selected === null ? 'page' : undefined}
                onClick={() => setDrawer(false)}>All work</a>
            </div>
          </li>
          {shown.map(({ area, depth, path, leaf }) => {
            const current = area.id === selected;
            return <li key={area.id}>
              <div className="nav-row" data-current={current} data-top={!finding && depth === 0}
                style={{ paddingInlineStart: 6 + (finding ? 0 : Math.min(depth, 8)) * 16 }}>
                {finding || leaf
                  ? <span className="nav-fold" aria-hidden="true" />
                  : <button type="button" className="nav-fold" aria-expanded={!folded.has(area.id)} aria-label={'Subareas of ' + area.name}
                    onClick={() => fold(area.id)}><Icon name={folded.has(area.id) ? 'right' : 'down'} size={12} /></button>}
                <a className="nav-link" href={areaLink(place, area.id)} aria-current={current ? 'page' : undefined}
                  onClick={() => setDrawer(false)}>{finding ? path : area.name}</a>
                {manage && <span className="nav-actions">
                  {area.canAdd && <button type="button" className="nav-icon nav-small" aria-label={'Add area under ' + area.name}
                    title="Add area" disabled={pending} onClick={event => edit({ kind: 'add', area }, event.currentTarget)}>
                    <Icon name="plus" size={13} />
                  </button>}
                  <button type="button" className="nav-icon nav-small" aria-label={'Edit ' + area.name} title="Edit"
                    disabled={pending} onClick={event => edit({ kind: 'edit', area }, event.currentTarget)}>
                    <Icon name="pen" size={13} />
                  </button>
                </span>}
              </div>
              {editor(area.id)}
            </li>;
          })}
        </ul>
        {finding && !shown.length && <p className="nav-empty">No area matches</p>}
        {!finding && !rows.length && <p className="nav-empty">No areas yet.</p>}
      </nav>
      {layout.open && <AreaPicker place={place} tree={tree} selected={selected} />}
      <div className="nav-splitter" role="separator" aria-orientation="vertical" aria-label="Resize areas" tabIndex={0}
        aria-valuemin={navWidth.min} aria-valuemax={navWidth.max} aria-valuenow={layout.width}
        title="Drag to resize · double-click to reset · Enter to collapse"
        onDoubleClick={() => resize(navLayout.width)}
        onKeyDown={event => {
          const step = { ArrowLeft: -navWidth.step, ArrowRight: navWidth.step }[event.key];
          if (step) {
            event.preventDefault();
            resize(layout.width + step);
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            resize(event.key === 'Home' ? navWidth.min : navWidth.max);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            toggle(false);
          }
        }}
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />
    </div>}
  </div>;
}

const saved = { add: 'Area added.', rename: 'Area renamed.', move: 'Area moved.', archive: 'Area archived.' };

function AreaForm({ selection, tree, pending, setPending, changeAction, close }: {
  selection: Selection;
  tree: Tree;
  pending: boolean;
  setPending: (busy: boolean) => void;
  changeAction: ChangeAction;
  close: (message?: string) => void;
}) {
  const [mode, setMode] = useState<'rename' | 'move' | 'archive'>('rename');
  const [error, setError] = useState('');
  const operation = useRef<string | null>(null);
  const kind = selection.kind === 'add' ? 'add' : mode;
  const name = selection.area?.name;
  const parents = selection.kind === 'edit'
    ? outline(tree).filter(row => canMoveTo(selection.area, row.area, tree)) : [];
  const root = selection.kind === 'edit' && canMoveTo(selection.area, null, tree);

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

  return <form className="nav-form" onSubmit={submit} onChange={draft}
    onKeyDown={event => {
      if (event.key === 'Escape' && !pending) {
        event.stopPropagation();
        close();
      }
    }}>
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
          {parents.map(parent => <option key={parent.area.id} value={parent.area.id}>{parent.path}</option>)}
        </select>
      </label> : <p>No other area can contain {name}.</p>)}
      {kind === 'archive' && <p>Archive {name} and its subareas? They’ll disappear from Work and new requests.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="nav-form-actions">
        <button className="primary" disabled={kind === 'move' && !root && !parents.length}>
          {kind === 'add' ? 'Add area' : kind === 'archive' ? 'Archive area' : 'Save changes'}
        </button>
        <button className="text-action" type="button" onClick={() => close()}>Cancel</button>
      </div>
    </fieldset>
  </form>;
}
