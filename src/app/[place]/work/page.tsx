import { AreaTalk } from '@/domains/assistant/features/talk';
import { WorkList } from '@/domains/work-items/features/list/work-list';
import type { ListSettings } from '@/domains/work-items/core/ports/settings';
import { resolvePlace, listSource, pageRows, type Route } from '../../resolve';
import { PageState } from '../../page-state';
import { attempt, SiteError } from '@/shared/primitives/errors';

export const metadata = { title: 'Work' };

async function saveSettings(key: string, value: ListSettings) {
  'use server';
  return attempt(async () => (await resolvePlace(key)).settings.save(value));
}

async function older(key: string, before: string) {
  'use server';
  return attempt(async () => {
    if (typeof before !== 'string' || !/^before:[\w-]{1,200}$/.test(before)) throw new SiteError('INVALID');
    return pageRows((await resolvePlace(key)).work, before);
  });
}

export default async function WorkPage({ params }: { params: Promise<Route> }) {
  const { place } = await params;
  try {
    const { settings, ...list } = await listSource(place);
    return <><AreaTalk areas={list.areas.map(({ id, name }) => ({ id, name }))} />
    <WorkList key={place} {...list} olderAction={older.bind(null, place)}
      initial={await settings.read()} saveAction={saveSettings.bind(null, place)} /></>;
  } catch (error) {
    return <PageState error={error} />;
  }
}
