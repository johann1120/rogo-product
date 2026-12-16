import { expect, it } from 'vitest';
import { coreError } from '@/platform/connection/errors';
import { SITE_ERROR_CODES, SiteApiError } from '@/shared/core-api';
import { pageError, SiteError } from '@/shared/primitives/errors';

const retryAt = '2026-12-16T00:00:00.000Z';
it.each(SITE_ERROR_CODES)('preserves %s and keeps the private cause off the page', code => {
  const cause = new SiteApiError(code, 'private body', 400, 'trace', retryAt, 'stale_version');
  const error = coreError(cause);
  expect(error).toBeInstanceOf(SiteError);
  expect(error).toMatchObject({ code, retryAt, reason: 'stale_version', cause });
  expect(pageError(error)).toMatchObject({ code, retryAt });
  expect(JSON.stringify(pageError(error))).not.toMatch(/private body|stale_version|trace/);
});

it.each([
  ['open_conversations', /close/i],
  ['messages_per_person', /your daily/i],
  ['messages_per_customer', /site/i],
  ['new_limit', /limit/i],
  [undefined, /limit/i],
] as const)('explains the %s limit', (reason, message) => {
  const failure = coreError(new SiteApiError('LIMIT_REACHED', 'private body', 429, null, retryAt, reason));
  expect(pageError(failure)).toMatchObject({ message: expect.stringMatching(message), retryAt });
  expect(pageError(failure).message).not.toMatch(/_|private/);
});

it('keeps an unexpected cause server-side', () => {
  const cause = new Error('private');
  expect(coreError(cause)).toMatchObject({ code: 'UNAVAILABLE', cause });
  expect(JSON.stringify(pageError(coreError(cause)))).not.toContain('private');
});
