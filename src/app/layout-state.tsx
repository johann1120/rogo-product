'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ConversationSettings, WindowPlace } from '@/domains/work-items/core/ports/settings';
import { Navigator, type NavigatorProps, type NavLayout } from '@/domains/areas/features/navigator';
import type { Result } from '@/shared/primitives/errors';

type Save = (value: ConversationSettings) => Promise<Result<void>>;
type LayoutContext = {
  layout: ConversationSettings; update: (next: ConversationSettings) => void;
  windowed: boolean; setWindowed: (windowed: boolean) => void; keepWindow: (window: WindowPlace) => void;
};

const Context = createContext<LayoutContext | null>(null);

export function LayoutState({ initial, save, children }: { initial: ConversationSettings; save: Save; children: ReactNode }) {
  const [layout, setLayout] = useState(initial);
  const [windowed, setWindowed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const update = useCallback((next: ConversationSettings) => {
    setLayout(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(next).catch(() => undefined), 400);
  }, [save]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const latest = useRef(layout);
  useEffect(() => {
    latest.current = layout;
  }, [layout]);
  const keepWindow = useCallback((window: WindowPlace) => update({ ...latest.current, window }), [update]);
  return <Context.Provider value={{ layout, update, windowed, setWindowed, keepWindow }}>{children}</Context.Provider>;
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
