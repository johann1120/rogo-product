import { headers } from 'next/headers';
import type { CurrentPerson } from '@/platform/authentication/current-person';
import { readConfig } from '@/platform/connection/config';
import { connection } from '@/platform/connection/connection';
import type { Work } from '@/domains/work-items/core/ports/work';
import { SiteError } from '@/shared/primitives/errors';
import type { ResolvedPlace } from './place';
import { corePlace } from './core-place';
import { samplePlace } from './sample-place';

export type Route = { place: string };

export async function resolvePlace(key?: string, identity?: CurrentPerson): Promise<ResolvedPlace> {
  const config = readConfig();
  if (config.data === 'sample') return samplePlace(key, identity);
  return corePlace(await connection(config, await headers()), key);
}

export async function relatedRows(work: Work, ids: string[]): Promise<{
  matches: Awaited<ReturnType<Work['related']>>;
  notice?: string;
}> {
  try {
    return { matches: await work.related(ids) };
  } catch (error) {
    if (!(error instanceof SiteError) || error.code !== 'LIMIT_REACHED') throw error;
    return { matches: {}, notice: 'Related work is temporarily unavailable.' +
      (error.retryAt ? ' Try again at ' + error.retryAt + '.' : '') };
  }
}

export async function pageRows(work: Work, before?: string) {
  const { rows, olderDone } = await work.list(before);
  const related: Awaited<ReturnType<Work['related']>> = {};
  let relatedNotice: string | undefined;
  for (let index = 0; index < rows.length; index += 20) {
    const { matches, notice } = await relatedRows(work, rows.slice(index, index + 20).map(row => row.id));
    if (notice) {
      relatedNotice = notice;
      break;
    }
    Object.assign(related, matches);
  }
  const similar = Object.fromEntries(rows.map(({ id }) => [id, related[id]?.similar.slice(0, 3) ?? []]));
  return { rows, olderDone, similar, relatedNotice };
}

export async function listSource(key?: string) {
  const { work, areas, settings, place, progress } = await resolvePlace(key);
  return { ...await pageRows(work), place: place.key, areas, settings, stations: await progress.stations() };
}
