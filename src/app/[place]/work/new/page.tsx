import { resolvePlace, type Route } from '@/app/resolve';
import { create, similar } from '@/app/work-actions';
import { PageState } from '@/app/page-state';
import { SiteError } from '@/shared/primitives/errors';
import { NewRequest } from '@/domains/work-items/features/create/new-request';

export default async function New({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  try {
    const { place, areas } = await resolvePlace(key);
    if (!place.can.canCreate) throw new SiteError('NOT_ALLOWED');
    return <NewRequest place={key} areas={areas} projects={place.projects.map(({ name, projectId }) => ({ name, projectId }))}
      createAction={create.bind(null, key)} similarAction={similar.bind(null, key)} />;
  } catch (error) {
    return <PageState error={error} place={key} />;
  }
}
