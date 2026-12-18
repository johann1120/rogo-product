'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  ConversationFile, Earlier, Reply, SentFile, Subject, Thread, Updates, Viewing,
} from '../../core/ports/assistant';
import { conversationFileTypes, maxConversationFile, maxMessageFiles } from '../../core/services/conversation';
import { pageError, type Result } from '@/shared/primitives/errors';

export type Command = 'send' | 'answer' | 'accept' | 'dismiss' | 'undo';

export type ConversationActions = {
  current: () => Promise<Result<Thread>>;
  start: (subject: Subject) => Promise<Result<Thread>>;
  earlier: (before?: string) => Promise<Result<Earlier>>;
  history: (id: string, after: number) => Promise<Result<Updates>>;
  respond: (op: string, id: string, command: Command, value: string | Reply, viewing?: Viewing[], fileIds?: string[]) => Promise<Result<void>>;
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

  const respond = useCallback((command: Command, value: string | Reply, viewing: Viewing[] = []) => {
    if (!thread || busy) return;
    void run(async () => {
      setThinking(command === 'send');
      const fileIds = command === 'send' ? attached.map(file => file.id) : [];
      const key = JSON.stringify([thread.id, command, value, viewing, fileIds]);
      if (retry.current?.key !== key) retry.current = { key, op: crypto.randomUUID() };
      unwrap(await actions.respond(retry.current.op, thread.id, command, value, viewing, fileIds));
      retry.current = null;
      if (command === 'send') {
        setDraft('');
        setAttached([]);
      }
      if (command === 'accept' || command === 'undo') refresh();
      await load(thread.id);
    });
  }, [actions, attached, busy, load, refresh, run, thread]);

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

  const restart = useCallback(() => {
    if (!thread || busy) return;
    void run(async () => {
      const opened = unwrap(await actions.start(thread.subject));
      current.current = undefined;
      retry.current = null;
      setReading(undefined);
      setLog(undefined);
      setDraft('');
      setAttached([]);
      setThread(opened);
      await load(opened.id);
    });
  }, [actions, busy, load, run, thread]);

  const read = useCallback((id: string | null) => {
    if (id === null) {
      setReading(undefined);
      return;
    }
    void run(async () => setReading(unwrap(await actions.history(id, 0))));
  }, [actions, run]);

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
    respond, restart, composer, reading, read, actions,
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
