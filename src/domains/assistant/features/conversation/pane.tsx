'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import type { ConversationFile, Thread, Updates } from '../../core/ports/assistant';
import type { Local } from '../../core/services/commands';
import { fileFormats, fileNameOf } from '../../core/services/file-formats';
import type { Seen } from '../../core/services/viewing';
import type { Result } from '@/shared/primitives/errors';
import { Icon, type IconName } from '@/shared/ui/icons';
import { IconButton } from '@/shared/ui/controls';
import { Composer } from './composer';
import { Transcript } from './transcript';
import { useConversation } from './state';
import './conversation.css';

export type Placement = 'Panels' | 'Bar' | 'Full' | 'Window';
export type Dock = { open: boolean; width: number };
export type PaneLayout = { placement: Placement; dock: Dock };
export type Item = { id: string; href: string; number: string; title: string; status: string };
export type Brief = { changed: Item[]; waiting: Item[] };
export type Lookup = {
  find: (words: string) => Promise<Result<Item[]>>;
  status: () => Promise<Result<Item[]>>;
  since: () => Promise<Result<Brief>>;
};
export type WindowControls = { open: () => void; focus: () => void; putBack: () => void };

type Card = { id: string; title: string; items: Item[]; empty: string };

export const dockWidth = { min: 320, max: 960, step: 16, initial: 400 };

function clampDock(width: number) {
  return Math.max(dockWidth.min, Math.min(dockWidth.max, Math.round(width)));
}

function dockKey(key: string, width: number) {
  switch (key) {
    case 'ArrowLeft': return width + dockWidth.step;
    case 'ArrowRight': return width - dockWidth.step;
    case 'Home': return dockWidth.min;
    case 'End': return dockWidth.max;
    default: return null;
  }
}

const placements: { value: Placement; icon: IconName }[] = [
  { value: 'Panels', icon: 'panels' },
  { value: 'Bar', icon: 'bar' },
  { value: 'Full', icon: 'full' },
  { value: 'Window', icon: 'window' },
];

export function PlacementSwitch({ value, onChange }: { value: Placement; onChange: (next: Placement) => void }) {
  return <div className="placement-switch" role="group" aria-label="Conversation placement">
    {placements.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
      onClick={() => onChange(option.value)}><Icon name={option.icon} size={14} />{option.value}</button>)}
  </div>;
}

function Items({ items }: { items: Item[] }) {
  return <ul className="card-items">
    {items.map(item => <li key={item.id}>
      <a href={item.href}><span className="muted">{item.number}</span> {item.title}</a>
      <span className="card-status">{item.status}</span>
    </li>)}
  </ul>;
}

function BriefCard({ brief }: { brief: Brief }) {
  if (!brief.changed.length && !brief.waiting.length) return null;
  return <section className="brief" aria-label="Since yesterday">
    <strong>Since yesterday</strong>
    {brief.waiting.length > 0 && <><p>{brief.waiting.length === 1 ? 'One request waits on you.' : brief.waiting.length + ' requests wait on you.'}</p><Items items={brief.waiting} /></>}
    {brief.changed.length > 0 && <><p>{brief.changed.length === 1 ? 'One request moved.' : brief.changed.length + ' requests moved.'}</p><Items items={brief.changed} /></>}
  </section>;
}

function History({ close }: { close: () => void }) {
  const state = useConversation()!;
  const [threads, setThreads] = useState<Thread[]>();
  const [older, setOlder] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const first = useRef<HTMLButtonElement>(null);
  async function more(before?: string) {
    const result = await state.actions.earlier(before);
    if (result.error) {
      setProblem('Couldn’t load earlier conversations.');
      return;
    }
    setThreads(list => [...(before ? list ?? [] : []), ...result.value.threads]);
    setOlder(result.value.older);
  }
  useEffect(() => {
    void more();
  }, []);
  useEffect(() => first.current?.focus(), [threads === undefined]);
  return <section className="conv-sheet" aria-label="Earlier conversations">
    <div className="sheet-head">
      <strong>Earlier conversations</strong>
      <button type="button" className="text-action" onClick={close}>Close</button>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {!threads && !problem && <p className="muted" role="status">Loading</p>}
    {threads && !threads.length && <p className="muted">No earlier conversations.</p>}
    {threads && threads.length > 0 && <ul className="history">
      {threads.map((thread, index) => <li key={thread.id}>
        <button ref={index === 0 ? first : undefined} type="button" className="text-action" onClick={() => {
          state.read(thread.id);
          close();
        }}>{thread.title}</button>
        <span className="muted">{thread.subject.kind === 'product' ? 'The product' : thread.subject.kind === 'area' ? 'An area' : 'A request'}</span>
      </li>)}
    </ul>}
    {older && <button type="button" className="text-action" onClick={() => void more(older)}>Show older conversations</button>}
  </section>;
}

function Files({ close }: { close: () => void }) {
  const state = useConversation()!;
  const [files, setFiles] = useState<ConversationFile[]>();
  const [problem, setProblem] = useState('');
  const id = state.thread?.id;
  useEffect(() => {
    if (!id) return;
    void state.actions.files(id).then(result => result.error ? setProblem('Couldn’t list the files.') : setFiles(result.value));
  }, [id, state.actions]);
  const href = (fileId: string) => state.base + encodeURIComponent(fileId) + '?download=1';
  return <section className="conv-sheet" aria-label="Files">
    <div className="sheet-head">
      <strong>Files</strong>
      <button type="button" className="text-action" onClick={close}>Close</button>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {!files && !problem && <p className="muted" role="status">Loading</p>}
    {files && !files.length && <p className="muted">The agent hasn’t made any files yet.</p>}
    {files && files.length > 0 && <ul className="history">
      {files.map(file => <li key={file.key}>
        <a href={href(file.id)} download={fileNameOf(file)}>{file.name}</a>
        <span className="muted">{fileFormats[file.format].kind} · Version {file.version}</span>
        {file.versions.length > 0 && <ul aria-label={'Earlier versions of ' + file.name}>
          {file.versions.map(version => <li key={version.id}>
            <a href={href(version.id)} download={fileNameOf(file)}>Version {version.version}</a>
          </li>)}
        </ul>}
      </li>)}
    </ul>}
  </section>;
}

function NewConversation() {
  const state = useConversation();
  if (!state) return null;
  const running = state.busy || state.thinking || busyStates.includes(state.thread?.state ?? '');
  return <IconButton icon="plus" label="New conversation" disabled={!state.thread || running} onClick={state.restart} />;
}

function Head({ children, sheets, title = 'Conversation' }: { children: ReactNode; sheets?: ReturnType<typeof useSheet>; title?: string }) {
  return <div className="conv-head">
    <Icon name="chat" />
    <h2>{title}</h2>
    {sheets && <SheetButtons {...sheets} />}
    {sheets && <NewConversation />}
    <span className="conv-head-gap" />
    <div className="conv-place" role="group" aria-label="Where the conversation is">{children}</div>
  </div>;
}

const busyStates = ['Thinking', 'Working'];

function Thinking({ label }: { label: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <p className="thinking" role="status">
    <span className="thinking-mark" aria-hidden="true" />
    <span>{label}</span>
    {seconds > 0 && <span className="thinking-time">{seconds}s</span>}
  </p>;
}

type Body = { seen: Seen[]; lookup: Lookup; compact?: boolean; only?: number; quiet?: boolean };

function Reading({ log, close }: { log: Updates; close: () => void }) {
  const state = useConversation()!;
  return <>
    <p className="marker">
      Reading “{log.thread.title}”, an earlier conversation.{' '}
      <button type="button" className="text-action" onClick={close}>Back to the conversation</button>
    </p>
    <Transcript events={log.events} base={'/' + state.place + '/conversations/' + log.thread.id + '/'} busy ended respond={() => undefined} />
  </>;
}

function ConversationBody({ seen, lookup, compact, only, quiet }: Body) {
  const state = useConversation()!;
  const [cards, setCards] = useState<Card[]>([]);
  const [brief, setBrief] = useState<Brief>();
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (only) return;
    void lookup.since().then(result => !result.error && setBrief(result.value));
  }, [lookup, only]);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box && !state.reading) box.scrollTop = box.scrollHeight;
  }, [state.log, cards, state.reading]);
  async function local({ command, text }: Local) {
    const result = command === 'find' ? await lookup.find(text) : await lookup.status();
    const title = command === 'find' ? (text ? 'Requests matching “' + text + '”' : 'All requests') : 'In flight and waiting on you';
    const card = result.error ? { id: crypto.randomUUID(), title, items: [], empty: result.error.message }
      : { id: crypto.randomUUID(), title, items: result.value, empty: command === 'find' ? 'No request matches.' : 'Nothing is in flight.' };
    setCards(list => [...list, card]);
  }
  return <>
    <div ref={scroller} className="conv-scroll" role="log" aria-label="Messages" hidden={quiet}>
      {state.reading ? <Reading log={state.reading} close={() => state.read(null)} /> : <>
        {brief && <BriefCard brief={brief} />}
        {state.log && <Transcript events={state.log.events} base={state.base} busy={state.busy} only={only}
          ended={state.thread?.state === 'Ended'} respond={state.respond} edit={state.write} />}
        {!only && cards.map(card => <section key={card.id} className="list-card" aria-label={card.title}>
          <strong>{card.title}</strong>
          {card.items.length ? <Items items={card.items} /> : <p className="muted">{card.empty}</p>}
        </section>)}
        {(state.thinking || busyStates.includes(state.thread?.state ?? '')) && <Thinking label={state.thread?.state === 'Working' ? 'Working' : 'Thinking'} />}
      </>}
    </div>
    {!state.reading && <Composer seen={seen} compact={compact} local={command => void local(command)} />}
  </>;
}

type PaneProps = {
  layout: PaneLayout;
  onLayout: (next: PaneLayout) => void;
  seen: Seen[];
  lookup: Lookup;
  window?: WindowControls;
};

function useSheet() {
  const [sheet, setSheet] = useState<'history' | 'files' | null>(null);
  const toggle = (next: 'history' | 'files') => setSheet(current => current === next ? null : next);
  return { sheet, toggle, close: () => setSheet(null) };
}

function SheetButtons({ sheet, toggle }: ReturnType<typeof useSheet>) {
  return <div className="conv-sheets">
    <button type="button" aria-pressed={sheet === 'history'} onClick={() => toggle('history')}>Earlier</button>
    <button type="button" aria-pressed={sheet === 'files'} onClick={() => toggle('files')}>Files</button>
  </div>;
}

function Sheet({ sheet, close }: ReturnType<typeof useSheet>) {
  if (sheet === 'history') return <History close={close} />;
  if (sheet === 'files') return <Files close={close} />;
  return null;
}

export function ConversationWindow({ seen, lookup, putBack }: { seen: Seen[]; lookup: Lookup; putBack: () => void }) {
  const sheets = useSheet();
  return <section className="conv conv-window" aria-label="Conversation">
    <Head sheets={sheets}>
      <IconButton icon="panels" label="Put back in the page" onClick={putBack} />
    </Head>
    <Sheet {...sheets} />
    <ConversationBody seen={seen} lookup={lookup} />
  </section>;
}

export function ConversationPane({ layout, onLayout, seen, lookup, window: popped }: PaneProps) {
  const state = useConversation();
  const sheets = useSheet();
  const [bar, setBar] = useState(false);
  const [sheet, setSheet] = useState(false);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const dock = layout.dock;
  if (!state) return null;
  const set = (next: Partial<PaneLayout>) => onLayout({ ...layout, ...next });
  const setDock = (next: Partial<Dock>) => set({ dock: { ...dock, ...next, width: clampDock(next.width ?? dock.width) } });
  const place = (placement: Placement) => {
    if (placement === 'Window' && popped) popped.open();
    else set({ placement, dock: placement === 'Panels' ? { ...dock, open: true } : dock });
  };
  const controls = <>
    {layout.placement !== 'Bar' && <IconButton icon="bar" label="Bar" onClick={() => place('Bar')} />}
    {popped && <IconButton icon="window" label="Own window" onClick={() => place('Window')} />}
    {layout.placement === 'Full'
      ? <IconButton icon="exitFull" label="Exit full screen" onClick={() => place('Panels')} />
      : <IconButton icon="full" label="Full screen" onClick={() => place('Full')} />}
  </>;

  if (layout.placement === 'Window') {
    return <aside className="conv-rail" aria-label="Conversation in its own window">
      <IconButton icon="window" label="Go to window" onClick={() => popped?.focus()} />
      <IconButton icon="panelRight" label="Put back" onClick={() => popped?.putBack()} />
    </aside>;
  }

  if (layout.placement === 'Bar') {
    return <section className="conv conv-bar" data-open={bar} aria-label="Conversation">
      <Head sheets={sheets}>
        <IconButton icon={bar ? 'down' : 'up'} label={bar ? 'Shrink' : 'Show recent messages'} expanded={bar} onClick={() => setBar(!bar)} />
        <IconButton icon="panels" label="Dock as a panel" onClick={() => place('Panels')} />
        {controls}
      </Head>
      <Sheet {...sheets} />
      <ConversationBody seen={seen} lookup={lookup} compact only={4} quiet={!bar} />
    </section>;
  }

  if (layout.placement === 'Full') {
    return <section className="conv conv-full" aria-label="Conversation">
      <Head sheets={sheets}>{controls}</Head>
      <Sheet {...sheets} />
      <ConversationBody seen={seen} lookup={lookup} />
    </section>;
  }

  function pointer(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const width = drag.current.width + drag.current.x - event.clientX;
    if (width < dockWidth.min - 80) {
      drag.current = null;
      setDock({ open: false });
      return;
    }
    setDock({ width });
  }

  return <>
    <button type="button" className="conv-phone" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>Conversation</button>
    {dock.open
      ? <aside className="conv conv-dock" data-sheet={sheet} aria-label="Conversation" style={{ '--dock': dock.width + 'px' } as CSSProperties}
          onKeyDown={event => {
            if (event.key === 'Escape' && sheet) setSheet(false);
          }}>
          <div className="conv-splitter" role="separator" aria-orientation="vertical" aria-label="Resize conversation" tabIndex={0}
            aria-valuemin={dockWidth.min} aria-valuemax={dockWidth.max} aria-valuenow={dock.width}
            title="Drag to resize. Double-click to reset. Enter collapses."
            onPointerDown={event => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, width: dock.width };
            }}
            onPointerMove={pointer}
            onPointerUp={() => {
              drag.current = null;
            }}
            onDoubleClick={() => setDock({ width: dockWidth.initial })}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                setDock({ open: false });
                return;
              }
              const width = dockKey(event.key, dock.width);
              if (width === null) return;
              event.preventDefault();
              setDock({ width });
            }} />
          <Head sheets={sheets}>
            {controls}
            <IconButton className="conv-collapse" icon="panelRight" label="Collapse" onClick={() => setDock({ open: false })} />
            <IconButton className="conv-close" icon="close" label="Close" onClick={() => setSheet(false)} />
          </Head>
          <Sheet {...sheets} />
          <ConversationBody seen={seen} lookup={lookup} />
        </aside>
      : <aside className="conv-rail" aria-label="Conversation">
          <IconButton icon="chat" label="Show conversation" onClick={() => setDock({ open: true })} />
          {state.thread?.state === 'Waiting for you' ? null : <span className="muted">{state.thinking ? 'Thinking' : state.thread?.state}</span>}
        </aside>}
  </>;
}
