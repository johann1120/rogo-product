'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './controls.css';

export function Switch<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label?: string; count?: number }[]; value: T; onChange: (next: T) => void;
}) {
  return <div role="group" aria-label={label} className="switch">
    {options.map(option => (
      <button key={option.value} type="button" aria-label={option.count === undefined ? undefined : (option.label ?? option.value) + ' ' + option.count}
        aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
        {option.label ?? option.value}
        {option.count !== undefined && <span> {option.count}</span>}
      </button>
    ))}
  </div>;
}

export function Popover({ label, trigger, children, align = 'left' }: {
  label: string; trigger: ReactNode; children: ReactNode; align?: 'left' | 'right';
}) {
  const [open, show] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) show(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return <div className="popover" ref={root} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      show(false);
      button.current?.focus();
      event.stopPropagation();
    }
  }}>
    <button type="button" ref={button} className="trigger" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => show(!open)}>{trigger}</button>
    {open && <div id={id} role="group" aria-label={label} className="panel" data-align={align}>{children}</div>}
  </div>;
}

export function Tag({ name, remove }: { name: string; remove: () => void }) {
  return <button type="button" className="tag" aria-label={'Remove ' + name} onClick={remove}>
    {name}<span aria-hidden>×</span>
  </button>;
}

export function FoldRow({ name, count, columns, children }: {
  name: string; count: number; columns: number; children: ReactNode;
}) {
  const [open, show] = useState(true);
  return <tbody>
    {name && <tr className="fold"><th scope="rowgroup" colSpan={columns}>
      <button type="button" aria-expanded={open} onClick={() => show(!open)}>{name} <span>{count}</span></button>
    </th></tr>}
    {open && children}
  </tbody>;
}
