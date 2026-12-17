import { WorkList } from '@/domains/work-items/features/list/work-list';
import { listSource, type Route } from '../../resolve';
import { PageState } from '../../page-state';
import { olderWork, saveListSettings } from '../../list-actions';

export const metadata = { title: 'Work' };

type Search = { area?: string | string[] };

export default async function WorkPage({ params, searchParams }: { params: Promise<Route>; searchParams?: Promise<Search> }) {
  const { place } = await params;
  const { area } = await searchParams ?? {};
  try {
    const { settings, ...list } = await listSource(place);
    return <WorkList key={place} {...list} area={typeof area === 'string' ? area : null} olderAction={olderWork.bind(null, place)}
      initial={await settings.read()} saveAction={saveListSettings.bind(null, place)} />;
  } catch (error) {
    return <PageState error={error} />;
  }
}
