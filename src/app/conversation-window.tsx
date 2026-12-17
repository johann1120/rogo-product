'use client';

import type { ReactNode } from 'react';
import type { Transport } from '@/platform/events/feed';
import { ConversationWindow } from '@/domains/assistant/features/conversation/pane';
import { useConversation } from '@/domains/assistant/features/conversation/state';
import { useWindowSide } from '@/domains/assistant/features/window';
import { workUrl } from '@/domains/work-items/features/links';
import { ChatProvider, useLookup } from './chat';
import { useEventSignal } from './live';

export function WindowChat({ place, initial, transport, children }: { place: string; initial: string; transport?: Transport; children: ReactNode }) {
  const signal = useEventSignal(place, initial, transport);
  return <ChatProvider place={place} signal={signal}>{children}</ChatProvider>;
}

function Window({ place, write }: { place: string; write: (text: string) => void }) {
  const { seen, putBack } = useWindowSide(place, workUrl(place), write);
  const lookup = useLookup(place);
  return <ConversationWindow seen={seen} lookup={lookup} putBack={putBack} />;
}

export function WindowConversation() {
  const state = useConversation();
  return state ? <Window place={state.place} write={state.write} /> : null;
}
