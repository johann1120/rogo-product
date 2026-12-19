'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  ConversationFile, Earlier, Priority, Reply, SentFile, Subject, Thread, Updates, Viewing,
} from '../../core/ports/assistant';
import { conversationFileTypes, maxConversationFile, maxMessageFiles, openQuestion } from '../../core/services/conversation';
import { pageError, type Result } from '@/shared/primitives/errors';
import { useReplyLength } from './reply-length';

export type Command = 'send' | 'answer' | 'accept' | 'dismiss' | 'undo';

export type ConversationActions = {
  current: () => Promise<Result<Thread>>;
  start: (subject: Subject) => Promise<Result<Thread>>;
  earlier: (before?: string, q?: string) => Promise<Result<Earlier>>;
  rename: (id: string, name: string | null) => Promise<Result<Thread>>;
  pin: (id: string, pinned: boolean) => Promise<Result<Thread>>;
  history: (id: string, after: number) => Promise<Result<Updates>>;
  respond: (op: string, id: string, command: Command, value: string | Reply, viewing?: Viewing[], fileIds?: string[], priority?: Priority) => Promise<Result<void>>;
  stop: (id: string) => Promise<Result<void>>;
  upload: (form: FormData) => Promise<Result<SentFile>>;
  files: (id: string) => Promise<Result<ConversationFile[]>>;
};

export type Signal = { sequences: Record<string, number>; reread: boolean };

class DisplayError extends Error {}

function unwrap<T>(result: Result<T>): T {
  if (result.error) {
    const { message, retryAt } = result.error;
    throw new DisplayError(message + (retryAt ? ' Try again at ' + retryAt : ''));
  }
  return result.value;
}

function shown(cause: unknown) {
  return cause instanceof DisplayError ? cause.message : pageError(cause).message;
}

export function uploadProblem(file: File) {
  if (!conversationFileTypes.includes(file.type)) return file.name + ' can’t be sent. Send an image, PDF, text, Markdown, CSV or JSON file.';
  if (!file.size) return file.name + ' is empty.';
  if (file.size > maxConversationFile) return file.name + ' is larger than 10 MB.';
  return null;
}

export type Pending = { name: string; problem?: string };

type Payload = { text: string; viewing: Viewing[]; fileIds: string[]; priority: Priority };

export type Chip = {
  op: string;
  text: string;
  viewing: Viewing[];
  files: SentFile[];
  sent?: Payload;
  status?: 'sending' | 'unknown' | 'refused';
  problem?: string;
};

export const workingStates: Thread['state'][] = ['Thinking', 'Working'];

function relabel<T extends Thread | undefined>(thread: T, next: Thread): T {
  if (!thread || thread.id !== next.id) return thread;
  const changed: Thread = { ...thread, pinned: next.pinned };
  if (next.name === undefined) delete changed.name;
  else changed.name = next.name;
  return changed as T;
}

function relabelLog(log: Updates | undefined, next: Thread) {
  return log && log.thread.id === next.id ? { ...log, thread: relabel(log.thread, next) } : log;
}

function useConversationState(actions: ConversationActions, place: string, signal: Signal | undefined, refresh: () => void) {
  const [thread, setThread] = useState<Thread>();
  const [log, setLog] = useState<Updates>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState('');
  const [attached, setAttached] = useState<SentFile[]>([]);
  const [uploading, setUploading] = useState<Pending[]>([]);
  const [reading, setReading] = useState<Updates>();
  const current = useRef<Updates | undefined>(undefined);
  const retry = useRef<{ key: string; op: string } | null>(null);
  const composer = useRef<HTMLTextAreaElement | null>(null);
  const [mockups] = useState(() => new Map<string, Promise<string>>());
  const [queues, setQueues] = useState<Record<string, Chip[]>>({});
  const [stopping, setStopping] = useState(false);
  const flushing = useRef(false);
  const replyLength = useReplyLength();
  const settled = replyLength?.saved;

  const load = useCallback(async (id: string) => {
    const previous = current.current;
    const after = previous?.thread.id === id ? previous.cursor : 0;
    const update = unwrap(await actions.history(id, after));
    if (previous !== current.current) return;
    const turns = [...(after ? previous!.events : []), ...update.events];
    const merged = { ...update, events: [...new Map(turns.map(turn => [turn.sequence, turn])).values()] };
    current.current = merged;
    setLog(merged);
    setThread(merged.thread);
  }, [actions]);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (cause) {
      setError(shown(cause));
    } finally {
      setThinking(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run(async () => {
      const opened = unwrap(await actions.current());
      setThread(opened);
      await load(opened.id);
    });
  }, [actions, load, run]);

  const respond = useCallback((command: Command, value: string | Reply, viewing: Viewing[] = [], priority?: Priority) => {
    if (!thread || busy) return;
    void run(async () => {
      setThinking(command === 'send');
      if (command === 'send') await settled?.();
      const fileIds = command === 'send' ? attached.map(file => file.id) : [];
      const key = JSON.stringify([thread.id, command, value, viewing, fileIds, priority ?? null]);
      if (retry.current?.key !== key) retry.current = { key, op: crypto.randomUUID() };
      unwrap(await actions.respond(retry.current.op, thread.id, command, value, viewing, fileIds, priority));
      retry.current = null;
      if (command === 'send') {
        setDraft('');
        setAttached([]);
      }
      if (command === 'accept' || command === 'undo') refresh();
      await load(thread.id);
    });
  }, [actions, attached, busy, load, refresh, run, settled, thread]);

  const attach = useCallback(async (files: File[]) => {
    const room = maxMessageFiles - attached.length - uploading.length;
    const chosen = files.slice(0, Math.max(0, room));
    const problems = files.slice(chosen.length).map(file => file.name + ' wasn’t added: a message takes up to 10 files.');
    const pending = chosen.map(file => ({ name: file.name, problem: uploadProblem(file) ?? undefined }));
    problems.push(...pending.flatMap(item => item.problem ? [item.problem] : []));
    setError(problems.join(' '));
    const sending = chosen.filter(file => !uploadProblem(file));
    setUploading(list => [...list, ...sending.map(file => ({ name: file.name }))]);
    for (const file of sending) {
      const form = new FormData();
      form.set('file', file);
      try {
        const sent = unwrap(await actions.upload(form));
        setAttached(list => [...list, sent]);
      } catch (cause) {
        setError(file.name + ' wasn’t added. ' + shown(cause));
      } finally {
        setUploading(list => {
          const index = list.findIndex(item => item.name === file.name);
          return index < 0 ? list : [...list.slice(0, index), ...list.slice(index + 1)];
        });
      }
    }
  }, [actions, attached.length, uploading.length]);

  const detach = useCallback((id: string) => setAttached(list => list.filter(file => file.id !== id)), []);

  const write = useCallback((text: string) => {
    setDraft(text);
    requestAnimationFrame(() => {
      const box = composer.current;
      if (!box) return;
      box.focus();
      box.setSelectionRange(text.length, text.length);
    });
  }, []);

  const threadId = thread?.id;
  const queued = threadId ? queues[threadId] ?? [] : [];

  const setQueue = useCallback((id: string, change: (list: Chip[]) => Chip[]) => {
    setQueues(all => ({ ...all, [id]: change(all[id] ?? []) }));
  }, []);

  const queue = useCallback((text: string, viewing: Viewing[]) => {
    if (!threadId) return;
    setQueue(threadId, list => [...list, { op: crypto.randomUUID(), text, viewing, files: attached }]);
    setDraft('');
    setAttached([]);
  }, [attached, setQueue, threadId]);

  const unqueue = useCallback((op: string) => {
    if (threadId) setQueue(threadId, list => list.filter(chip => chip.op !== op));
  }, [setQueue, threadId]);

  const edit = useCallback((op: string) => {
    const chip = queued.find(item => item.op === op);
    if (!chip || chip.status === 'sending' || chip.status === 'unknown') return;
    unqueue(op);
    setDraft(text => text.trim() ? text + '\n\n' + chip.text : chip.text);
    setAttached(list => [...list, ...chip.files.filter(file => !list.some(item => item.id === file.id))]);
    composer.current?.focus();
  }, [queued, unqueue]);

  const dispatch = useCallback(async (op: string, priority: Priority) => {
    const id = threadId;
    const chip = queued.find(item => item.op === op);
    if (!id || !chip || chip.status === 'sending' || flushing.current) return;
    const payload = chip.sent ?? { text: chip.text, viewing: chip.viewing, fileIds: chip.files.map(file => file.id), priority };
    const mark = (change: Partial<Chip>) => setQueue(id, list => list.map(item => item.op === op ? { ...item, ...change } : item));
    flushing.current = true;
    mark({ sent: payload, status: 'sending', problem: undefined });
    try {
      await settled?.();
      const result = await actions.respond(op, id, 'send', payload.text, payload.viewing, payload.fileIds, payload.priority)
        .catch(() => ({ error: { code: 'UNAVAILABLE' as const, message: 'Not up to date', retryAt: undefined } }));
      if (!result.error) {
        setQueue(id, list => list.filter(item => item.op !== op));
        await load(id).catch(() => setError('Couldn’t refresh the conversation.'));
        return;
      }
      if (result.error.code === 'UNAVAILABLE') {
        mark({ status: 'unknown', problem: 'Not sure this was sent.' });
        return;
      }
      mark({ sent: undefined, status: 'refused', problem: result.error.message });
    } finally {
      flushing.current = false;
    }
  }, [actions, load, queued, setQueue, settled, threadId]);

  const stop = useCallback(async () => {
    if (!threadId || stopping) return;
    setStopping(true);
    setError('');
    try {
      unwrap(await actions.stop(threadId));
      await load(threadId);
    } catch (cause) {
      setError(shown(cause));
    } finally {
      setStopping(false);
    }
  }, [actions, load, stopping, threadId]);

  const waiting = !!thread && thread.state === 'Waiting for you' && !busy && !thinking && !!log && !openQuestion(log.events);
  useEffect(() => {
    const first = queued[0];
    if (!waiting || !first || first.status) return;
    void dispatch(first.op, 'next');
  }, [dispatch, queued, waiting]);

  const pending = queued.length > 0;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  const leave = useCallback(() => !pending || window.confirm('Your queued messages haven’t been sent and will be lost. Close anyway?'), [pending]);

  const restart = useCallback(() => {
    if (!thread || busy || !leave()) return;
    void run(async () => {
      const opened = unwrap(await actions.start(thread.subject));
      current.current = undefined;
      retry.current = null;
      setQueue(thread.id, () => []);
      setReading(undefined);
      setLog(undefined);
      setDraft('');
      setAttached([]);
      setThread(opened);
      await load(opened.id);
    });
  }, [actions, busy, leave, load, run, setQueue, thread]);

  const read = useCallback((id: string | null) => {
    if (id === null) {
      setReading(undefined);
      return;
    }
    void run(async () => setReading(unwrap(await actions.history(id, 0))));
  }, [actions, run]);

  const relabelled = useCallback((next: Thread) => {
    current.current = relabelLog(current.current, next);
    setThread(thread => relabel(thread, next));
    setLog(log => relabelLog(log, next));
    setReading(log => relabelLog(log, next));
  }, []);

  const rename = useCallback(async (id: string, name: string | null) => {
    const result = await actions.rename(id, name);
    if (!result.error) relabelled(result.value);
    return result;
  }, [actions, relabelled]);

  const pin = useCallback(async (id: string, pinned: boolean) => {
    const result = await actions.pin(id, pinned);
    if (!result.error) relabelled(result.value);
    return result;
  }, [actions, relabelled]);

  const seen = useRef<Signal | undefined>(undefined);
  useEffect(() => {
    if (busy || !thread || !signal || seen.current === signal) return;
    seen.current = signal;
    const sequence = signal.sequences[thread.id] ?? 0;
    const cursor = current.current?.cursor ?? 0;
    if (signal.reread || sequence > cursor || (sequence === cursor && thread.state === 'Working')) {
      void load(thread.id).catch(() => setError('Couldn’t refresh the conversation.'));
    }
  }, [thread, busy, load, signal]);

  return {
    place, thread, log, busy, error, thinking, draft, setDraft, write, attached, uploading, attach, detach,
    respond, restart, composer, reading, read, actions, mockups, rename, pin,
    queued, queue, unqueue, edit, dispatch, stop, stopping, leave,
    base: thread ? '/' + place + '/conversations/' + thread.id + '/' : '',
  };
}

export type ConversationState = ReturnType<typeof useConversationState>;

const Context = createContext<ConversationState | null>(null);

export function ConversationProvider({ actions, place, signal, refresh, children }: {
  actions: ConversationActions; place: string; signal?: Signal; refresh: () => void; children: ReactNode;
}) {
  const state = useConversationState(actions, place, signal, refresh);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useConversation() {
  return useContext(Context);
}
