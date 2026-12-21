import { extensions } from './extensions';
import { acceptProposal, declineProposal, retryProposal } from './proposal-actions';
import { headers } from 'next/headers';
import type { CurrentPerson } from '@/platform/authentication/current-person';
import { hostFor } from '@/platform/connection/host';
import { signOutLink } from '@/platform/authentication/sign-out';
import { readConfig } from '@/platform/connection/config';
import { connection } from '@/platform/connection/connection';
import { pageRows } from '@/domains/work-items/core/services/page';
export { pageRows, relatedRows } from '@/domains/work-items/core/services/page';
import type { ResolvedPlace } from './place';
import { corePlace } from './core-place';
import { samplePlace } from './sample-place';

export type Route = { place: string };

export async function resolvePlace(key?: string, identity?: CurrentPerson): Promise<ResolvedPlace> {
  const config = readConfig();
  if (config.data === 'sample') return samplePlace(key, identity);
  const incoming = await headers();
  const host = hostFor(incoming);
  return corePlace(await connection(host?.config ?? config, incoming), key);
}

export async function signOut() {
  if (readConfig().data === 'sample') return null;
  return signOutLink(await headers());
}

export async function listSource(key?: string) {
  const { work, areas, settings, place, progress, proposals } = await resolvePlace(key);
  const owner = place.can.canControlWork;
  const { workTitle, areaPlural, flightLabel, openLabel, doneLabel } = extensions(place);
  return {
    labels: { workTitle, areaPlural, flightLabel, openLabel, doneLabel }, ...await pageRows(work), place: place.key, areas,
    projects: await work.projectAreas(), settings, stations: await progress.stations(),
    owner, proposals: owner ? await proposals.list().catch(() => null) : null,
    proposalActions: owner ? {
      accept: acceptProposal.bind(null, place.key), decline: declineProposal.bind(null, place.key), retry: retryProposal.bind(null, place.key),
    } : undefined,
  };
}
