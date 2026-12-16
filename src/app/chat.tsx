'use client';

import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Panel, type Signal } from '@/domains/assistant/features/panel';
import { conversations, history, openThread, respond } from './assistant-actions';

export function Chat({ place, children, signal }: { signal?: Signal; place: string; children: ReactNode }) {
  const router = useRouter();
  const actions = useMemo(() => ({
    list: conversations.bind(null, place), history: history.bind(null, place),
    open: openThread.bind(null, place), respond: respond.bind(null, place),
  }), [place]);
  return <Panel signal={signal} actions={actions} place={place} refresh={() => router.refresh()}>{children}</Panel>;
}
