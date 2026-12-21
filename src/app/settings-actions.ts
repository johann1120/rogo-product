'use server';

import { attempt, SiteError } from '@/shared/primitives/errors';
import type { PolicyChange } from '@/domains/work-items/core/ports/controls';
import { text } from '@/domains/work-items/core/services/validation';
import { resolvePlace } from './resolve';

const modes = new Set(['manual', 'auto']);

export async function savePolicy(key: string, operation: string, change: PolicyChange) {
  return attempt(async () => {
    if (!change || !Number.isInteger(change.version) || ![change.accept, change.start, change.release].every(mode => modes.has(mode))) {
      throw new SiteError('INVALID');
    }
    const { version, accept, start, release } = change;
    return (await resolvePlace(text(key, 300))).policies.save(text(operation, 128), { version, accept, start, release });
  });
}
