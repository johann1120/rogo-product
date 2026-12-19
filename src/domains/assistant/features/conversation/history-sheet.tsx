'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Thread } from '../../core/ports/assistant';
import { conversationName, maxConversationName, maxConversationQuery } from '../../core/services/conversation';
import { Icon } from '@/shared/ui/icons';
import { useConversation } from './state';

const subjects: Record<Thread['subject']['kind'], string> = { product: 'The product', area: 'An area', request: 'A request' };

export function RenameForm({ thread, label, done }: { thread: Thread; label: string; done: (next?: Thread) => void }) {
  const state = useConversation()!;
  const [value, setValue] = useState(thread.name ?? '');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  async function save(event: FormEvent) {
    event.preventDefault();
    const name = value.trim() || null;
    if (name === (thread.name ?? null)) {
      done();
      return;
    }
    setSaving(true);
    const result = await state.rename(thread.id, name);
    setSaving(false);
    if (result.error) setProblem(result.error.message);
    else done(result.value);
  }
  function keys(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    done();
  }
  return <form className="rename" onSubmit={event => void save(event)} onKeyDown={keys}>
    <input ref={input} aria-label={label} placeholder={thread.title} maxLength={maxConversationName} value={value}
      onChange={event => setValue(event.target.value)} />
    <button type="submit" className="text-action" disabled={saving}>Save</button>
    <button type="button" className="text-action" onClick={() => done()}>Cancel</button>
    {problem && <p role="alert">{problem}</p>}
  </form>;
}

type Lists = { threads: Thread[]; pinned: Thread[]; older: string | null };

function Entry({ thread, renaming, rename, renamed, open, files, pin }: {
  thread: Thread; renaming: boolean; rename: () => void; renamed: (next?: Thread) => void; open: () => void; files: () => void; pin: () => void;
}) {
  const name = conversationName(thread);
  return <li className="history-entry" data-thread={thread.id}>
    {renaming
      ? <RenameForm thread={thread} label={'Name for “' + name + '”'} done={renamed} />
      : <button type="button" className="history-open" onClick={open}>{name}</button>}
    <div className="history-meta">
      <span className="muted">{subjects[thread.subject.kind]}{thread.name !== undefined && thread.title ? ': ' + thread.title : ''}</span>
      {!renaming && <span className="history-actions">
        <button type="button" className="text-action" aria-label={'Files in ' + name} onClick={files}>Files</button>
        <button type="button" className="text-action" aria-label={'Rename “' + name + '”'} onClick={rename}>Rename</button>
        <button type="button" className="text-action history-pin" aria-label={(thread.pinned ? 'Unpin “' : 'Pin “') + name + '”'}
          onClick={pin}>{thread.pinned ? 'Unpin' : 'Pin'}</button>
      </span>}
    </div>
  </li>;
}

export function HistorySheet({ close, files }: { close: () => void; files: (thread: Thread) => void }) {
  const state = useConversation()!;
  const [lists, setLists] = useState<Lists>();
  const [query, setQuery] = useState('');
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const asked = useRef(0);
  const search = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  const { actions } = state;

  const load = useCallback(async (before?: string) => {
    const ask = ++asked.current;
    const result = await actions.earlier(before, words || undefined);
    if (ask !== asked.current) return;
    if (result.error) {
      setProblem('Couldn’t load earlier conversations.');
      return;
    }
    setProblem('');
    const { threads, pinned, older } = result.value;
    setLists(shown => before && shown ? { ...shown, threads: [...shown.threads, ...threads], older } : { threads, pinned, older });
  }, [actions, words]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => search.current?.focus(), []);
  useEffect(() => {
    const timer = setTimeout(() => setWords(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    if (!focus) return;
    root.current?.querySelector<HTMLButtonElement>('[data-thread="' + focus + '"] .history-pin')?.focus();
    setFocus(null);
  }, [focus, lists]);

  function replaced(next: Thread) {
    setLists(shown => shown && {
      ...shown,
      threads: shown.threads.map(item => item.id === next.id ? next : item),
      pinned: shown.pinned.map(item => item.id === next.id ? next : item),
    });
  }

  function renamed(next?: Thread) {
    setRenaming(null);
    if (next) replaced(next);
  }

  async function pin(thread: Thread) {
    const result = await state.pin(thread.id, !thread.pinned);
    if (result.error) {
      setProblem(result.error.message);
      return;
    }
    const next = result.value;
    setFocus(next.id);
    if (next.pinned) {
      setLists(shown => shown && {
        ...shown,
        pinned: [next, ...shown.pinned.filter(item => item.id !== next.id)],
        threads: shown.threads.map(item => item.id === next.id ? next : item),
      });
      return;
    }
    if (lists?.threads.some(item => item.id === next.id)) {
      setLists(shown => shown && {
        ...shown,
        pinned: shown.pinned.filter(item => item.id !== next.id),
        threads: shown.threads.map(item => item.id === next.id ? next : item),
      });
      return;
    }
    await load();
  }

  const pinnedIds = new Set(lists?.pinned.map(thread => thread.id));
  const recent = lists?.threads.filter(thread => !pinnedIds.has(thread.id)) ?? [];
  const empty = lists && !lists.pinned.length && !recent.length;
  const entry = (thread: Thread) => <Entry key={thread.id} thread={thread} renaming={renaming === thread.id}
    rename={() => setRenaming(thread.id)} renamed={renamed} files={() => files(thread)} pin={() => void pin(thread)}
    open={() => {
      state.read(thread.id);
      close();
    }} />;

  return <section ref={root} className="conv-sheet history-sheet" aria-label="Earlier conversations">
    <div className="sheet-head">
      <strong>Earlier conversations</strong>
      <button type="button" className="text-action" onClick={close}>Close</button>
    </div>
    <div className="history-search" role="search">
      <Icon name="search" size={14} />
      <input ref={search} type="search" aria-label="Search earlier conversations" placeholder="Search by name or subject"
        maxLength={maxConversationQuery} value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            event.stopPropagation();
            setQuery('');
          }
        }} />
    </div>
    {problem && <p role="alert">{problem}</p>}
    {!lists && !problem && <p className="muted" role="status">Loading</p>}
    {empty && <p className="muted" role="status">{words ? 'No conversation matches “' + words + '”.' : 'No earlier conversations.'}</p>}
    {lists && lists.pinned.length > 0 && <section className="history-pinned" aria-label="Pinned">
      <h3><Icon name="pin" size={12} />Pinned</h3>
      <ul className="history">{lists.pinned.map(entry)}</ul>
    </section>}
    {recent.length > 0 && <section className="history-recent" aria-label="Recent">
      {lists!.pinned.length > 0 && <h3>Recent</h3>}
      <ul className="history">{recent.map(entry)}</ul>
    </section>}
    {lists?.older && <button type="button" className="text-action" onClick={() => void load(lists.older!)}>Show older conversations</button>}
  </section>;
}
