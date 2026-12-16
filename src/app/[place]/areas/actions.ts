'use server';

import { revalidatePath } from 'next/cache';
import type { AreaChange } from '@/domains/areas/core/ports/area-writes';
import { validChange } from '@/domains/areas/core/services/area-change';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { resolvePlace } from '../../resolve';

export async function changeArea(key: string, change: AreaChange) {
  return attempt(async () => {
    if (typeof key !== 'string' || !key.trim()) throw new SiteError('INVALID');
    validChange(change);
    const { areaWrites, place } = await resolvePlace(key);
    await areaWrites.apply(change);
    revalidatePath('/' + place.key + '/areas');
  });
}
