import { Talk } from '@/domains/assistant/features/talk';
import { AreaManager } from '@/domains/areas/features/area-manager';
import { workUrl } from '@/domains/work-items/features/links';
import { SiteError } from '@/shared/primitives/errors';
import { resolvePlace, type Route } from '../../resolve';
import { PageState } from '../../page-state';
import { changeArea } from './actions';

export const metadata = { title: 'Manage areas' };

export default async function AreasPage({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  try {
    const { place, tree } = await resolvePlace(key);
    if (!place.can.canManageAreas) throw new SiteError('NOT_ALLOWED');
    return <>
      <a className="text-action" href={workUrl(key)}>Back to Work</a>
      <AreaManager key={key} tree={tree} conversations={place.can.canTalkToAgent ? Object.fromEntries(tree.areas.map(area =>
        [area.id, <Talk key={area.id} subject={{ kind: 'area', id: area.id }}>Discuss</Talk>])) : undefined} changeAction={changeArea.bind(null, key)} />
    </>;
  } catch (error) {
    return <PageState error={error} place={key} />;
  }
}
