import type { CSSProperties, ReactNode } from 'react';
import { extensions } from '@/app/extensions';
import { PageState } from '@/app/page-state';
import { resolvePlace, type Route } from '@/app/resolve';
import { WindowChat } from '@/app/conversation-window';
import { SiteError } from '@/shared/primitives/errors';

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<Route> }) {
  const key = (await params).place;
  try {
    const { place, cursor } = await resolvePlace(key);
    if (!place.can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
    const { theme } = extensions(place);
    return <main className="conversation-window" style={theme as CSSProperties}>
      <WindowChat key={place.key} place={place.key} initial={cursor}>{children}</WindowChat>
    </main>;
  } catch (error) {
    return <main className="conversation-window"><PageState error={error} place={key} /></main>;
  }
}
