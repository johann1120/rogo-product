'use server';

import type { ListSettings } from '@/domains/work-items/core/ports/settings';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { pageRows, resolvePlace } from './resolve';

export async function saveListSettings(key: string, value: ListSettings) {
  return attempt(async () => (await resolvePlace(key)).settings.save(value));
}

export async function olderWork(key: string, before: string) {
  return attempt(async () => {
    if (typeof before !== 'string' || !/^before:[\w-]{1,200}$/.test(before)) throw new SiteError('INVALID');
    return pageRows((await resolvePlace(key)).work, before);
  });
}
