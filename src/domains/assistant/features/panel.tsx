'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { openQuestion, maxMessage } from '../core/services/conversation';
import type { Subject, Thread, Updates } from '../core/ports/assistant';
import { pageError, type Result } from '@/shared/primitives/errors';
import { Discuss } from './talk';
import { Transcript, type Respond } from './transcript';
import './panel.css';

type Actions = {
  list: () => Promise<Result<Thread[]>>;
  open: (op: string, subject: Subject) => Promise<Result<Thread>>;
  history: (id: string, after: number) => Promise<Result<Updates>>;
  respond: (op: string, id: string, command: Parameters<Respond>[0], value: Parameters<Respond>[1]) => Promise<Result<void>>;
};

export type Signal = { sequences: Record<string, number>; reread: boolean };
type Props = { signal?: Signal; place: string; children: ReactNode; actions: Actions; refresh: () => void };

class DisplayError extends Error {}

const narrowest = 340;
const besideWork = 400;
const step = 32;

function unwrap<T>(result: Result<T>): T {
  if (result.error) {
    const { message, retryAt } = result.error;
    throw new DisplayError(message + (retryAt ? ' Try again at ' + retryAt : ''));
  }
  return result.value;
}

export function Panel({ place, signal, actions, refresh, children }: Props) {
  const [visible, show] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [log, setLog] = useState<Updates>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState('');
  const [width, setWidth] = useState<number>();
  const [dragging, setDragging] = useState(false);
  const side = useRef<HTMLElement>(null);
  const initiator = useRef<HTMLElement | null>(null);
  const hide = useRef<HTMLButtonElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  const current = useRef<Updates | undefined>(undefined);
  const retry = useRef<{ key: string; op: string } | null>(null);
  const thread = log?.thread;
  const ended = thread?.state === 'Ended';

  const widest = () => Math.max(narrowest, window.innerWidth - besideWork);

  function resize(next: number) {
    setWidth(Math.round(Math.min(Math.max(next, narrowest), widest())));
  }

  function closePanel() {
    show(false);
    initiator.current?.focus();
  }

  const load = useCallback(async (id: string) => {
    const previous = current.current;
    const after = previous?.thread.id === id ? previous.cursor : 0;
    const update = unwrap(await actions.history(id, after));
    if (previous !== current.current) return;
    const turns = [...(after ? previous!.events : []), ...update.events];
    const merged = { ...update, events: [...new Map(turns.map(turn => [turn.sequence, turn])).values()] };
    current.current = merged;
    setLog(merged);
    setThreads(list => [merged.thread, ...list.filter(item => item.id !== id)]);
  }, [actions]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof DisplayError ? cause.message : pageError(cause).message);
    } finally {
      setThinking(false);
      setBusy(false);
    }
  }

  function start(subject: Subject) {
    initiator.current = document.activeElement as HTMLElement;
    show(true);
    void run(async () => {
      setThreads(unwrap(await actions.list()));
      const item = unwrap(await actions.open(crypto.randomUUID(), subject));
      if (item.id !== thread?.id) setDraft('');
      await load(item.id);
    });
  }

  const respond: Respond = (command, value) => {
    if (!thread) return;
    void run(async () => {
      setThinking(command === 'send');
      const key = JSON.stringify([thread.id, command, value]);
      if (retry.current?.key !== key) retry.current = { key, op: crypto.randomUUID() };
      unwrap(await actions.respond(retry.current.op, thread.id, command, value));
      retry.current = null;
      if (command === 'send') setDraft('');
      if (command === 'accept' || command === 'undo') refresh();
      await load(thread.id);
    });
  };

  useEffect(() => {
    if (visible) hide.current?.focus();
  }, [visible]);

  useEffect(() => {
    const transcript = messages.current;
    if (!transcript || !log) return;
    const newest = log.events.at(-1);
    const comparison = [...transcript.querySelectorAll<HTMLElement>('.comparison')].at(-1);
    if (newest?.proposal?.status === 'pending' && comparison) {
      transcript.scrollTop += comparison.getBoundingClientRect().top - transcript.getBoundingClientRect().top - 12;
    } else transcript.scrollTop = transcript.scrollHeight;
  }, [log]);

  const seen = useRef<Signal | undefined>(undefined);
  useEffect(() => {
    if (!visible || busy || !thread || ended || !signal || seen.current === signal) return;
    seen.current = signal;
    const sequence = signal.sequences[thread.id] ?? 0;
    const cursor = current.current?.cursor ?? 0;
    if (signal.reread || sequence > cursor || (sequence === cursor && thread.state === 'Working')) {
      void load(thread.id).catch(() => setError('Couldn’t refresh the conversation.'));
    }
  }, [thread, visible, busy, ended, load, signal]);

  return <Discuss.Provider value={start}>
    <div className="with-chat" data-open={visible} style={width ? { '--chat': width + 'px' } as CSSProperties : undefined}>
      <div>{children}</div>
      {visible && <aside ref={side} className="conversation" aria-label="Conversation" onKeyDown={event => {
        if (event.key === 'Escape') closePanel();
      }}>
        <div className="chat-resize" role="separator" aria-orientation="vertical" aria-label="Resize conversation"
          title="Drag to resize. Double-click to reset." tabIndex={0} data-active={dragging}
          aria-valuemin={narrowest} aria-valuenow={width}
          onPointerDown={event => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={event => {
            if (dragging && side.current) resize(side.current.getBoundingClientRect().right - event.clientX);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onDoubleClick={() => setWidth(undefined)}
          onKeyDown={event => {
            const direction = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
            if (!direction) return;
            event.preventDefault();
            resize((width ?? side.current?.offsetWidth ?? narrowest) + direction * step);
          }} />
        <header>
          <div className="chat-actions"><strong>Conversation</strong>
            <button ref={hide} aria-label="Hide conversation" onClick={closePanel}>×</button>
          </div>
          {threads.length > 0 && <select aria-label="Your conversations" value={thread?.id ?? ''} disabled={busy}
            onChange={e => {
              const id = e.target.value;
              setDraft('');
              void run(() => load(id));
            }}>
            {!thread && <option value="">Resume a conversation</option>}
            {threads.map(item => <option key={item.id} value={item.id}>{item.title}{item.state === 'Ended' ? ' (ended)' : ''}</option>)}
          </select>}
        </header>
        <div ref={messages} className="transcript" role="log">
          {log && <Transcript events={log.events} busy={busy} ended={ended} respond={respond}
            base={'/' + place + '/conversations/' + log.thread.id + '/'} />}
        </div>
        <footer>
          {error && <p role="alert">{error}</p>}
          {thread && <div className="chat-actions">
            <span role="status">{thinking ? 'Thinking' : thread.state}</span>
            {!ended && <button className="text-action" disabled={busy} onClick={() => respond('close', '')}>End conversation</button>}
          </div>}
          {log && thread && !ended && !openQuestion(log.events) && <form className="editor" onSubmit={e => {
            e.preventDefault();
            if (draft.trim()) respond('send', draft.trim());
          }}>
            <textarea aria-label="Message" placeholder="Describe a change or ask a question" rows={2} maxLength={maxMessage}
              disabled={busy} value={draft} onChange={e => setDraft(e.target.value)} />
            <button className="primary" disabled={busy || !draft.trim() || thread.state !== 'Waiting for you'}>Send</button>
          </form>}
        </footer>
      </aside>}
    </div>
  </Discuss.Provider>;
}
