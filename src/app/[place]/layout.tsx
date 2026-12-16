import { Live } from '../live';
import { Talk } from '@/domains/assistant/features/talk';
import { redirect } from 'next/navigation';
import { workUrl } from '@/domains/work-items/features/links';
import type { ReactNode } from 'react';
import { Shell } from '@/platform/shell/shell';
import { resolvePlace, type Route } from '../resolve';
import { PageState } from '../page-state';

async function change(key: string) {
  'use server';
  const { identity, place } = await resolvePlace(key);
  await identity.remember(place);
  redirect(workUrl(place.key));
}

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<Route> }) {
  try {
    const { place, me, cursor } = await resolvePlace((await params).place);
    const shell = <Shell place={place} me={me} change={change}
      talk={<Talk subject={{ kind: 'product', id: place.productId }}>Ask the agent</Talk>}>{children}</Shell>;
    return <Live key={place.key} place={place.key} initial={cursor} canTalk={place.can.canTalkToAgent}>{shell}</Live>;
  } catch (error) {
    return <PageState error={error} />;
  }
}
