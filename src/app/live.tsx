'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { browserTransport, classifyEvents, follow, type Transport } from '@/platform/events/feed';
import { Chat } from './chat';

type Props = {
  place: string;
  initial: string;
  canTalk: boolean;
  children: ReactNode;
  transport?: Transport;
};

export function Live({ place, initial, canTalk, children, transport }: Props) {
  const router = useRouter();
  const refresh = useRef(router.refresh);
  refresh.current = router.refresh;
  const [signal, setSignal] = useState<{ sequences: Record<string, number>; reread: boolean }>();
  const start = useRef({ place, initial });
  useEffect(() => {
    if (place !== start.current.place) start.current = { place, initial };
    return follow(place, start.current.initial, transport ?? browserTransport(), page => {
      const { reload, signal } = classifyEvents(page);
      if (reload) refresh.current();
      if (signal) setSignal(signal);
    });
  }, [place, transport]);

  return canTalk ? <Chat place={place} signal={signal}>{children}</Chat> : children;
}
