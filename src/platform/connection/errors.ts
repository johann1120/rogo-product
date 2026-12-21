import { SiteApiError } from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';

const limits = new Map([
  ['open_conversations', 'Close an open conversation before starting another.'],
  ['messages_per_person', 'You’ve reached your daily message limit.'],
  ['messages_per_customer', 'This site has reached its daily message limit.'],
]);

export function coreError(cause: unknown): SiteError {
  if (cause instanceof SiteError) return cause;
  if (!(cause instanceof SiteApiError)) return new SiteError('UNAVAILABLE', undefined, undefined, undefined, cause);
  const { code, reason, retryAt } = cause;
  const message = code === 'LIMIT_REACHED' ? limits.get(reason ?? '') ?? 'Limit reached.'
    : reason === 'not_offered' ? cause.message : undefined;
  return new SiteError(code, message, retryAt, reason, cause);
}
