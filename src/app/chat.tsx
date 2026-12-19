'use client';

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ConversationProvider, useConversation, type ConversationActions, type Signal } from '@/domains/assistant/features/conversation/state';
import { ConversationPane, PlacementSwitch, type Lookup, type PaneLayout, type Placement } from '@/domains/assistant/features/conversation/pane';
import { viewingOf, type Labels, type Seen } from '@/domains/assistant/core/services/viewing';
import { usePageWindow, type PageWindow } from '@/domains/assistant/features/window';
import { WindowNotice } from '@/domains/assistant/features/window-notice';
import { current, earlier, files, history, pin, rename, respond, start, stop, upload } from './assistant-actions';
import { find, since, status } from './conversation-lookup';
import { useLayout } from './layout-state';

function useActions(place: string): ConversationActions {
  return useMemo(() => ({
    current: current.bind(null, place), start: start.bind(null, place), earlier: earlier.bind(null, place), history: history.bind(null, place),
    respond: respond.bind(null, place), upload: upload.bind(null, place), files: files.bind(null, place), stop: stop.bind(null, place),
    rename: rename.bind(null, place), pin: pin.bind(null, place),
  }), [place]);
}

export function useLookup(place: string): Lookup {
  return useMemo(() => ({ find: find.bind(null, place), status: status.bind(null, place), since: since.bind(null, place) }), [place]);
}

export function ChatProvider({ place, children, signal }: { signal?: Signal; place: string; children: ReactNode }) {
  const router = useRouter();
  const actions = useActions(place);
  return <ConversationProvider actions={actions} place={place} signal={signal} refresh={() => router.refresh()}>{children}</ConversationProvider>;
}

const WindowContext = createContext<PageWindow | null>(null);

function PageWindowHost({ place, children }: { place: string; children: ReactNode }) {
  const { windowed, setWindowed, layout, keepWindow } = useLayout();
  const popped = usePageWindow(place, windowed, setWindowed, layout.window ?? null, keepWindow);
  return <WindowContext.Provider value={popped}>
    {children}
    <WindowNotice text={popped.notice} dismiss={popped.dismiss} />
  </WindowContext.Provider>;
}

export function Chat({ place, children, signal }: { signal?: Signal; place: string; children: ReactNode }) {
  return <ChatProvider place={place} signal={signal}><PageWindowHost place={place}>{children}</PageWindowHost></ChatProvider>;
}

function useWindowWriter() {
  return useContext(WindowContext)?.write;
}

export function useConversationWindow(seen?: Seen[]) {
  const popped = useContext(WindowContext);
  const share = popped?.share;
  useEffect(() => {
    if (seen) share?.(seen);
  }, [share, seen]);
  return popped?.controls;
}

export function useSeen(labels: Labels) {
  const pathname = usePathname();
  const area = useSearchParams().get('area');
  return useMemo(() => viewingOf(pathname, area, labels), [pathname, area, labels]);
}

function usePlacement() {
  const { layout, update, windowed, setWindowed } = useLayout();
  const popped = useConversationWindow();
  const placement: PaneLayout['placement'] = windowed ? 'Window' : layout.placement;
  function choose(next: Placement) {
    if (next === 'Window') {
      if (windowed) popped?.focus();
      else popped?.open();
      return;
    }
    if (windowed && popped) popped.putBack();
    else setWindowed(false);
    update({ ...layout, placement: next, panels: next === 'Panels' ? { ...layout.panels, dock: { ...layout.panels.dock, open: true } } : layout.panels });
  }
  return { layout, update, placement, choose };
}

export function DockedConversation({ place, labels }: { place: string; labels: Labels }) {
  const { layout, update, placement } = usePlacement();
  const seen = useSeen(labels);
  const popped = useConversationWindow(seen);
  const lookup = useLookup(place);
  return <ConversationPane layout={{ placement, dock: layout.panels.dock }} seen={seen} lookup={lookup} window={popped}
    onLayout={next => update({ ...layout, placement: next.placement === 'Window' ? layout.placement : next.placement, panels: { ...layout.panels, dock: next.dock } })} />;
}

export function HeaderPlacement() {
  const { placement, choose } = usePlacement();
  return <PlacementSwitch value={placement} onChange={choose} />;
}

export function StartRequest({ label, href }: { label: string; href: string }) {
  const state = useConversation();
  const { layout, update, placement } = usePlacement();
  const writeInWindow = useWindowWriter();
  if (!state) return <a className="primary" href={href}>{label}</a>;
  return <button type="button" className="primary" onClick={() => {
    if (placement === 'Window' && writeInWindow) {
      writeInWindow('/new ');
      return;
    }
    if (placement === 'Panels' && !layout.panels.dock.open) update({ ...layout, panels: { ...layout.panels, dock: { ...layout.panels.dock, open: true } } });
    state.write('/new ');
  }}>{label}</button>;
}
