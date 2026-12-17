'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './split.css';

export const listHeight = { min: 120, max: 900, step: 32, initial: 320 };

export function clampHeight(height: number) {
  return Math.max(listHeight.min, Math.min(listHeight.max, Math.round(height)));
}

function keyHeight(key: string, height: number) {
  switch (key) {
    case 'ArrowUp': return height - listHeight.step;
    case 'ArrowDown': return height + listHeight.step;
    case 'Home': return listHeight.min;
    case 'End': return listHeight.max;
    default: return null;
  }
}

export function RequestSplit({ list, children }: { list: ReactNode; children: ReactNode }) {
  const [height, setHeight] = useState(listHeight.initial);
  const [open, setOpen] = useState(true);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  return <div className="split" data-list={open}>
    <section className="split-list" aria-label="Request list" hidden={!open} style={{ '--list-height': height + 'px' } as CSSProperties}>
      {list}
    </section>
    <div className="split-bar">
      {open && <div className="split-handle" role="separator" aria-orientation="horizontal" aria-label="Resize request list" tabIndex={0}
        aria-valuemin={listHeight.min} aria-valuemax={listHeight.max} aria-valuenow={height}
        title="Drag to resize. Double-click to reset. Enter hides the list."
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { y: event.clientY, height };
        }}
        onPointerMove={event => {
          if (drag.current) setHeight(clampHeight(drag.current.height + event.clientY - drag.current.y));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onDoubleClick={() => setHeight(listHeight.initial)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            setOpen(false);
            requestAnimationFrame(() => toggle.current?.focus());
            return;
          }
          const next = keyHeight(event.key, height);
          if (next === null) return;
          event.preventDefault();
          setHeight(clampHeight(next));
        }} />}
      <button ref={toggle} type="button" className="text-action" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide the list' : 'Show the list'}
      </button>
    </div>
    <section className="split-request" aria-label="Opened request">{children}</section>
  </div>;
}
