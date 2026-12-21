import { WorkPolicyForm } from '@/domains/work-items/features/settings/work-policy';
import { workUrl } from '@/domains/work-items/features/links';
import { SiteError } from '@/shared/primitives/errors';
import { resolvePlace, type Route } from '../../resolve';
import { PageState } from '../../page-state';
import { savePolicy } from '../../settings-actions';

export const metadata = { title: 'Product settings' };

export default async function SettingsPage({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  try {
    const { place, policies } = await resolvePlace(key);
    if (!place.can.canControlWork) throw new SiteError('NOT_ALLOWED');
    const policy = await policies.read();
    return <>
      <a href={workUrl(place.key)} className="back">‹ Back to Work</a>
      <h1 className="title">{place.product} settings</h1>
      <WorkPolicyForm initial={policy} saveAction={savePolicy.bind(null, place.key)} />
    </>;
  } catch (error) {
    return <PageState error={error} place={key} />;
  }
}
