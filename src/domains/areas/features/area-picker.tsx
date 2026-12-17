'use client';

import { useEffect, useEffectEvent, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Tree } from '../core/ports/areas';
import { findAreas, outline } from '../core/services/outline';
import { areaLink } from './area-link';
import { Icon } from '@/shared/ui/icons';
import './navigator.css';

export type AreaPickerProps = { place: string; tree: Tree; selected: string | null; rail?: boolean };

type Item = { id: string | null; label: string; depth: number };

export function AreaPicker({ place, tree, selected, rail = false }: AreaPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [at, setAt] = useState<CSSProperties | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const list = useId();
  const rows = outline(tree);
  const all: Item[] = [{ id: null, label: 'All work', depth: 0 }, ...rows.map(row => ({ id: row.area.id, label: row.area.name, depth: row.depth }))];
  const text = query.trim().toLowerCase();
  const items: Item[] = text
    ? [...all.slice(0, 1).filter(item => item.label.toLowerCase().includes(text)),
      ...findAreas(rows, text).map(row => ({ id: row.area.id, label: row.path, depth: 0 }))]
    : all;
  const index = Math.max(0, Math.min(active, items.length - 1));
  const current = rows.find(row => row.area.id === selected)?.area.name ?? 'All work';
  const option = (n: number) => list + '-' + n;

  function show() {
    back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const box = trigger.current?.getBoundingClientRect();
    setAt(box?.width ? {
      left: Math.max(8, Math.min(box.right + 6, window.innerWidth - 328)),
      top: Math.max(8, Math.min(box.top, window.innerHeight - 400)),
    } : null);
    setQuery('');
    setActive(Math.max(0, all.findIndex(item => item.id === selected)));
    setOpen(true);
  }

  function hide(restore: boolean) {
    setOpen(false);
    if (restore) (back.current?.isConnected ? back.current : trigger.current)?.focus();
    back.current = null;
  }

  const shortcut = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'j') return;
    event.preventDefault();
    if (open) hide(true);
    else show();
  });

  const outside = useEffectEvent((event: Event) => {
    if (open && !root.current?.contains(event.target as Node)) hide(false);
  });

  useEffect(() => {
    document.addEventListener('keydown', shortcut);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('keydown', shortcut);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(option(index))?.scrollIntoView?.({ block: 'nearest' });
  });

  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(Math.max(0, Math.min(items.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : items.length - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const link = document.getElementById(option(index));
      if (!link) return;
      setOpen(false);
      link.click();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      hide(true);
    }
  }

  return <div className="area-picker-root" ref={root}>
    {rail && <button ref={trigger} type="button" className="area-picker-trigger" aria-haspopup="dialog" aria-expanded={open}
      aria-keyshortcuts="Meta+J Control+J" aria-label={'Switch area: ' + current} title="Switch area · ⌘J"
      onClick={() => open ? hide(true) : show()}>
      <span className="area-picker-icon"><Icon name="area" /></span>
      <span className="area-picker-current">{current}</span>
    </button>}
    {open && <div className="area-picker" role="dialog" aria-label="Switch area" style={at ?? undefined} data-anchored={!!at}>
      <div className="nav-find">
        <Icon name="search" size={14} />
        <input ref={input} role="combobox" aria-label="Find an area" placeholder="Switch area" value={query}
          aria-expanded="true" aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={items.length ? option(index) : undefined}
          onChange={event => { setQuery(event.target.value); setActive(0); }} onKeyDown={key} />
      </div>
      <div id={list} role="listbox" aria-label="Areas" className="area-picker-list">
        {items.map((item, n) => <a key={item.id ?? ''} id={option(n)} role="option" aria-selected={n === index}
          aria-current={item.id === selected ? 'page' : undefined} href={areaLink(place, item.id)}
          className="area-picker-item" style={{ paddingInlineStart: 10 + Math.min(item.depth, 8) * 14 }}
          onPointerMove={() => setActive(n)} onClick={() => setOpen(false)}>
          <Icon name={item.id === null ? 'list' : 'area'} size={13} />
          <span>{item.label}</span>
          {item.id === selected && <Icon name="check" size={12} />}
        </a>)}
        {!items.length && <p className="area-picker-empty">No area matches</p>}
      </div>
      <p className="area-picker-hint" aria-hidden="true">↑↓ to move · Enter to open · Esc to close</p>
    </div>}
  </div>;
}
