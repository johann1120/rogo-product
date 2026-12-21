'use server';

import { attempt } from '@/shared/primitives/errors';
import { text } from '@/domains/work-items/core/services/validation';
import { resolvePlace } from './resolve';

export async function acceptProposal(key: string, id: string, operation: string, projectId?: string) {
  return attempt(async () => (await resolvePlace(text(key, 300))).proposals
    .accept(text(operation, 128), text(id, 200), projectId === undefined ? undefined : text(projectId, 64)));
}

export async function declineProposal(key: string, id: string, operation: string) {
  return attempt(async () => (await resolvePlace(text(key, 300))).proposals.decline(text(operation, 128), text(id, 200)));
}

export async function retryProposal(key: string, id: string, operation: string) {
  return attempt(async () => (await resolvePlace(text(key, 300))).proposals.retry(text(operation, 128), text(id, 200)));
}
