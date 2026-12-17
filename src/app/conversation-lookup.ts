'use server';

import type { Row } from '@/domains/work-items/core/ports/work';
import { changedSince, inFlight, startOfYesterday, waitingOn, cardLimit } from '@/domains/work-items/core/services/brief';
import { search } from '@/domains/work-items/core/services/list';
import { requestUrl } from '@/domains/work-items/features/links';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { text } from '@/domains/work-items/core/services/validation';
import { resolvePlace } from './resolve';

function items(place: string, rows: Row[]) {
  return rows.map(row => ({
    id: row.id, href: requestUrl(place, row.id), number: row.number ?? '', title: row.title,
    status: row.status.waitingOn === 'you' ? 'Waiting on you' : row.status.label,
  }));
}

async function rowsOf(key: string) {
  const resolved = await resolvePlace(text(key, 300));
  if (!resolved.place.can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
  const [page, projects] = await Promise.all([resolved.work.list(), resolved.work.projectAreas()]);
  return { place: resolved.place, rows: page.rows, areas: resolved.areas, projects };
}

export async function find(key: string, words: string) {
  return attempt(async () => {
    const { place, rows, areas, projects } = await rowsOf(key);
    if (typeof words !== 'string' || words.length > 200) throw new SiteError('INVALID');
    const query = words.trim();
    return items(place.key, search(rows, areas, 'all', query, projects).slice(0, cardLimit));
  });
}

export async function status(key: string) {
  return attempt(async () => {
    const { place, rows } = await rowsOf(key);
    return items(place.key, inFlight(rows));
  });
}

export async function since(key: string) {
  return attempt(async () => {
    const { place, rows } = await rowsOf(key);
    return { changed: items(place.key, changedSince(rows, startOfYesterday(new Date()))), waiting: items(place.key, waitingOn(rows)) };
  });
}
