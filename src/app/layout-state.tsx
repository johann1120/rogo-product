'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ConversationSettings, WindowPlace } from '@/domains/work-items/core/ports/settings';
import { Navigator, type NavigatorProps, type NavLayout } from '@/domains/areas/features/navigator';
import { ReplyLength, type Reply } from '@/domains/assistant/features/conversation/reply-length';
import type { Result } from '@/shared/primitives/errors';

type Save = (value: ConversationSettings) => Promise<Result<void>>;
type LayoutContext = {
  layout: ConversationSettings; update: (next: ConversationSettings) => void;
  windowed: boolean; setWindowed: (windowed: boolean) => void; keepWindow: (window: WindowPlace) => void;
};

const Context = createContext<LayoutContext | null>(null);

const delay = 400;

function useSaver(initial: ConversationSettings, save: Save, refused: (kept: ConversationSettings, last: boolean) => void) {
  const chain = useRef(Promise.resolve(true));
  const sent = useRef(0);
  const waiting = useRef<ConversationSettings | null>(null);
  const confirmed = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = waiting.current;
    waiting.current = null;
    if (next) {
      const number = ++sent.current;
      chain.current = chain.current.then(async () => {
        const result = await save(next).catch(() => null);
        if (result && !result.error) {
          confirmed.current = next;
          return true;
        }
        refused(confirmed.current, number === sent.current && !waiting.current);
        return false;
      });
    }
    return chain.current;
  }, [refused, save]);
  const queue = useCallback((next: ConversationSettings, now = false) => {
    waiting.current = next;
    clearTimeout(timer.current);
    if (now) void flush();
    else timer.current = setTimeout(() => void flush(), delay);
  }, [flush]);
  useEffect(() => () => {
    clearTimeout(timer.current);
  }, []);
  return { queue, flush };
}

export function LayoutState({ initial, save, children }: { initial: ConversationSettings; save: Save; children: ReactNode }) {
  const [layout, setLayout] = useState(initial);
  const [windowed, setWindowed] = useState(false);
  const [problem, setProblem] = useState('');
  const latest = useRef(layout);
  const set = useCallback((next: ConversationSettings) => {
    latest.current = next;
    setLayout(next);
  }, []);
  const refused = useCallback((kept: ConversationSettings, last: boolean) => {
    if (!last || (latest.current.reply ?? 'Normal') === (kept.reply ?? 'Normal')) return;
    set({ ...latest.current, reply: kept.reply ?? 'Normal' });
    setProblem('Couldn’t save the answer length. It stays ' + (kept.reply ?? 'Normal') + '.');
  }, [set]);
  const { queue, flush } = useSaver(initial, save, refused);
  const update = useCallback((next: ConversationSettings) => {
    const { reply } = latest.current;
    const kept = { ...next, ...(reply !== undefined && { reply }) };
    set(kept);
    queue(kept);
  }, [queue, set]);
  const keepWindow = useCallback((window: WindowPlace) => update({ ...latest.current, window }), [update]);
  const choose = useCallback((reply: Reply) => {
    const next = { ...latest.current, reply };
    setProblem('');
    set(next);
    queue(next, true);
  }, [queue, set]);
  const reply = useMemo(() => ({ value: layout.reply ?? 'Normal', choose, saved: flush, problem }), [choose, flush, layout.reply, problem]);
  return <Context.Provider value={{ layout, update, windowed, setWindowed, keepWindow }}>
    <ReplyLength.Provider value={reply}>{children}</ReplyLength.Provider>
  </Context.Provider>;
}

export function useLayout() {
  const context = useContext(Context);
  if (!context) throw new Error('LayoutState is missing');
  return context;
}

export function WorkspaceNavigator(props: Omit<NavigatorProps, 'selected' | 'open' | 'width' | 'onLayout'>) {
  const { layout, update } = useLayout();
  const selected = useSearchParams().get('area');
  const full = layout.placement === 'Full';
  const nav = layout.panels.nav;
  const onLayout = (next: NavLayout) => update({
    ...layout, placement: full && next.open ? 'Panels' : layout.placement, panels: { ...layout.panels, nav: next },
  });
  return <Navigator {...props} selected={selected} open={full ? false : nav.open} width={nav.width} onLayout={onLayout} />;
}
