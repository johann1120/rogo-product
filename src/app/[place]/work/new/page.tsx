import { resolvePlace, type Route } from '@/app/resolve';
import { create, similar } from '@/app/work-actions';
import { PageState } from '@/app/page-state';
import { SiteError } from '@/shared/primitives/errors';
import { extensions } from '@/app/extensions';

export default async function New({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  try {
    const { place, areas } = await resolvePlace(key);
    if (!place.can.canCreate) throw new SiteError('NOT_ALLOWED');
    const { createForm: Form } = extensions(place);
    return <Form place={key} areas={areas}
      createAction={create.bind(null, key)} similarAction={similar.bind(null, key)} />;
  } catch (error) {
    return <PageState error={error} place={key} />;
  }
}
