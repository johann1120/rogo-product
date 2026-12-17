import { requestView } from '@/app/request-view';
import { listSource, type Route } from '@/app/resolve';
import { PageState } from '@/app/page-state';
import { olderWork, saveListSettings } from '@/app/list-actions';
import { WorkList } from '@/domains/work-items/features/list/work-list';
import { RequestSplit } from '@/domains/work-items/features/request/split';

type Search = { area?: string | string[] };

export default async function Request({ params, searchParams }: { params: Promise<Route & { id: string }>; searchParams?: Promise<Search> }) {
  const { place, id } = await params;
  const { area: given } = await searchParams ?? {};
  const area = typeof given === 'string' ? given : null;
  try {
    const { settings, ...list } = await listSource(place);
    const [initial, request] = await Promise.all([settings.read(), requestView({ id, place }, true, area)]);
    return <RequestSplit list={<WorkList key={place} {...list} area={area} selected={id} olderAction={olderWork.bind(null, place)}
      initial={initial} saveAction={saveListSettings.bind(null, place)} />}>{request}</RequestSplit>;
  } catch (error) {
    return <PageState error={error} place={place} />;
  }
}
