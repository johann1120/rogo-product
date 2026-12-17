'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { browserTransport, classifyEvents, follow, type Transport } from '@/platform/events/feed';
import type { Signal } from '@/domains/assistant/features/conversation/state';
import { Chat } from './chat';

type Props = {
  place: string;
  initial: string;
  canTalk: boolean;
  children: ReactNode;
  transport?: Transport;
};

export function useEventSignal(place: string, initial: string, transport?: Transport, reload?: () => void) {
  const changed = useRef(reload);
  changed.current = reload;
  const [signal, setSignal] = useState<Signal>();
  const start = useRef({ place, initial });
  useEffect(() => {
    if (place !== start.current.place) start.current = { place, initial };
    return follow(place, start.current.initial, transport ?? browserTransport(), page => {
      const { reload, signal } = classifyEvents(page);
      if (reload) changed.current?.();
      if (signal) setSignal(signal);
    });
  }, [place, transport]);
  return signal;
}

export function Live({ place, initial, canTalk, children, transport }: Props) {
  const router = useRouter();
  const signal = useEventSignal(place, initial, transport, () => router.refresh());
  return canTalk ? <Chat place={place} signal={signal}>{children}</Chat> : children;
}
