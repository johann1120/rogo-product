'use server';

import { revalidatePath } from 'next/cache';
import { attempt } from '@/shared/primitives/errors';
import { validateAnswer } from '@/domains/intake/core/services/answers';
import type { Submission } from '@/domains/intake/core/ports/intake';
import { requestUrl } from '@/domains/work-items/features/links';
import { resolvePlace } from './resolve';

export async function answer(key: string, id: string, submission: Submission) {
  return attempt(async () => {
    validateAnswer(key, id, submission);
    const { intake } = await resolvePlace(key);
    await intake.answer(id, submission);
    revalidatePath(requestUrl(key, id));
  });
}
