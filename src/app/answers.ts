'use server';

import { revalidatePath } from 'next/cache';
import { attempt, SiteError } from '@/shared/primitives/errors';
import { isId } from '@/shared/primitives/answers';
import { validateSubmission } from '@/domains/intake/core/services/answers';
import type { Submission } from '@/domains/intake/core/ports/intake';
import { requestUrl } from '@/domains/work-items/features/links';
import { resolvePlace } from './resolve';

export async function answer(key: string, id: string, submission: Submission) {
  return attempt(async () => {
    if (!isId(key) || !isId(id)) throw new SiteError('INVALID');
    validateSubmission(submission);
    const { intake } = await resolvePlace(key);
    await intake.answer(id, submission);
    revalidatePath(requestUrl(key, id));
  });
}
