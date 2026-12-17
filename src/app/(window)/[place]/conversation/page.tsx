import type { Metadata } from 'next';
import { WindowConversation } from '@/app/conversation-window';

export const metadata: Metadata = { title: 'Conversation' };

export default function Page() {
  return <WindowConversation />;
}
