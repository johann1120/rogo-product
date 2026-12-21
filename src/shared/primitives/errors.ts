export type ErrorCode = 'NOT_FOUND' | 'NOT_ALLOWED' | 'INVALID' | 'LIMIT_REACHED' | 'UNAVAILABLE';

export class SiteError extends Error {
  constructor(readonly code: ErrorCode, message: string = code, readonly retryAt?: string, readonly reason?: string, cause?: unknown) {
    super(message, { cause });
  }
}

export function pageError(error: unknown) {
  const failure = error instanceof SiteError ? error : new SiteError('UNAVAILABLE');
  const messages = {
    NOT_FOUND: 'No such request',
    NOT_ALLOWED: 'This action isn’t available to you.',
    INVALID: failure.reason === 'stale_version' ? 'This has changed since you opened it. Reload to see the latest version.'
      : failure.reason === 'not_offered' ? failure.message : 'Check the details and try again.',
    LIMIT_REACHED: failure.message === 'LIMIT_REACHED' ? 'Limit reached.' : failure.message,
    UNAVAILABLE: 'Not up to date',
  };
  return { code: failure.code, message: messages[failure.code], retryAt: failure.retryAt };
}

export type Result<T> = { value: T; error?: never } | { error: ReturnType<typeof pageError>; value?: never };

export async function attempt<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { value: await run() };
  } catch (error) {
    return { error: pageError(error) };
  }
}
