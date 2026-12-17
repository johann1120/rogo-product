import { resolvePlace, type Route } from '@/app/resolve';
import { create, similar } from '@/app/work-actions';
import { PageState } from '@/app/page-state';
import { SiteError } from '@/shared/primitives/errors';
import { Talk } from '@/domains/assistant/features/talk';
import { extensions } from '@/app/extensions';

export default async function New({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  try {
    const { place, areas } = await resolvePlace(key);
    if (!place.can.canCreate) throw new SiteError('NOT_ALLOWED');
    if (place.can.canTalkToAgent) return <>
      <h1 className="title">New request</h1>
      <p>Describe what you want to change. You can review the request before accepting it.</p>
      <Talk primary subject={{ kind: 'product', id: place.productId }}>Start conversation</Talk>
    </>;
    const { createForm: Form } = extensions(place);
    return <Form place={key} areas={areas}
      createAction={create.bind(null, key)} similarAction={similar.bind(null, key)} />;
  } catch (error) {
    return <PageState error={error} place={key} />;
  }
}
