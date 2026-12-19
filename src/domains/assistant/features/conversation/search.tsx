'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { IconButton } from '@/shared/ui/controls';

function matchesIn(root: HTMLElement, query: string) {
  const needle = query.toLocaleLowerCase();
  const ranges: Range[] = [];
  for (const area of root.querySelectorAll('[data-search]')) {
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement?.closest('.visually-hidden')) continue;
      const text = node.data.toLocaleLowerCase();
      for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + needle.length);
        ranges.push(range);
      }
    }
  }
  return ranges;
}

function highlights() {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') return null;
  return CSS.highlights;
}

export function ConversationSearch({ scope, content, asked, close }: {
  scope: RefObject<HTMLElement | null>; content: unknown; asked: number; close: () => void;
}) {
  const [query, setQuery] = useState('');
  const [ranges, setRanges] = useState<Range[]>([]);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [asked]);

  useEffect(() => {
    const root = scope.current;
    const words = query.trim();
    const found = root && words ? matchesIn(root, words) : [];
    setRanges(found);
    setIndex(current => found.length ? Math.min(current, found.length - 1) : 0);
  }, [query, content, scope]);

  useEffect(() => {
    const registry = highlights();
    const current = ranges[index];
    registry?.set('conv-match', new Highlight(...ranges));
    registry?.set('conv-match-current', new Highlight(...(current ? [current] : [])));
    current?.startContainer.parentElement?.scrollIntoView?.({ block: 'center' });
    return () => {
      registry?.delete('conv-match');
      registry?.delete('conv-match-current');
    };
  }, [ranges, index]);

  function step(by: number) {
    if (!ranges.length) return;
    setIndex(current => (current + by + ranges.length) % ranges.length);
  }

  const count = !query.trim() ? '' : ranges.length ? (index + 1) + ' of ' + ranges.length : 'No matches';
  return <div className="conv-search" role="search" aria-label="Search the conversation">
    <input ref={input} type="search" aria-label="Find in the conversation" placeholder="Find in the conversation" value={query}
      onChange={event => {
        setQuery(event.target.value);
        setIndex(0);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          step(event.shiftKey ? -1 : 1);
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }} />
    <span className="conv-search-count" role="status">{count}</span>
    <IconButton icon="up" label="Previous match" disabled={!ranges.length} onClick={() => step(-1)} />
    <IconButton icon="down" label="Next match" disabled={!ranges.length} onClick={() => step(1)} />
    <IconButton icon="close" label="Close search" onClick={close} />
  </div>;
}
