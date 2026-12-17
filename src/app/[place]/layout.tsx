import { extensions } from '../extensions';
import { Live } from '../live';
import { redirect } from 'next/navigation';
import { workUrl } from '@/domains/work-items/features/links';
import { WaitingOnYou, waitingOnYou } from '@/domains/work-items/features/waiting/waiting';
import type { ReactNode } from 'react';
import { Shell } from '@/platform/shell/shell';
import { resolvePlace, signOut, type Route } from '../resolve';
import { PageState } from '../page-state';
import { LayoutState, WorkspaceNavigator } from '../layout-state';
import { DockedConversation, HeaderPlacement, StartRequest } from '../chat';
import { changeArea } from '../area-actions';
import { saveLayout } from '../assistant-actions';

async function change(key: string) {
  'use server';
  const { identity, place } = await resolvePlace(key);
  await identity.remember(place);
  redirect(workUrl(place.key));
}

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<Route> }) {
  try {
    const { place, me, cursor, work, areas, tree, layout } = await resolvePlace((await params).place);
    const { navigation, theme, createLabel } = extensions(place);
    const [{ rows }, conversation, leave] = await Promise.all([work.list(), layout.read(), signOut()]);
    const waiting = waitingOnYou(rows);
    const talk = place.can.canTalkToAgent;
    const labels = {
      areas: Object.fromEntries(areas.map(area => [area.id, area.name])),
      requests: Object.fromEntries(rows.map(row => [row.id, row.title])),
    };
    const shell = <Shell navigation={navigation} theme={theme} createLabel={createLabel} place={place} me={me} change={change} signOut={leave}
      waiting={<WaitingOnYou place={place.key} waiting={waiting} />}
      placement={talk ? <HeaderPlacement /> : undefined}
      startRequest={talk ? <StartRequest label={createLabel} href={'/' + place.key + '/work/new'} /> : undefined}
      navigator={<WorkspaceNavigator place={place.key} tree={tree} canManage={place.can.canManageAreas}
        changeAction={changeArea.bind(null, place.key)} />}
      conversation={talk ? <DockedConversation place={place.key} labels={labels} /> : undefined}>{children}</Shell>;
    return <LayoutState initial={conversation} save={saveLayout.bind(null, place.key)}>
      <Live key={place.key} place={place.key} initial={cursor} canTalk={talk}>{shell}</Live>
    </LayoutState>;
  } catch (error) {
    return <PageState error={error} />;
  }
}
