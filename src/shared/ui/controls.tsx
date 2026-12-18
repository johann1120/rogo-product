'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import './controls.css';

export function IconButton({ icon, label, onClick, pressed, expanded, disabled, className = '' }: {
  icon: IconName; label: string; onClick: () => void; pressed?: boolean; expanded?: boolean; disabled?: boolean; className?: string;
}) {
  return <button type="button" className={'icon-button ' + className} aria-label={label} title={label}
    aria-pressed={pressed} aria-expanded={expanded} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />
  </button>;
}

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
  label: string; trigger: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); align?: 'left' | 'right';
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

  function close() {
    show(false);
    button.current?.focus();
  }

  return <div className="popover" ref={root} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      close();
      event.stopPropagation();
    }
  }}>
    <button type="button" ref={button} className="trigger" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => show(!open)}>{trigger}</button>
    {open && <div id={id} role="group" aria-label={label} className="panel" data-align={align}>
      {typeof children === 'function' ? children(close) : children}
    </div>}
  </div>;
}
