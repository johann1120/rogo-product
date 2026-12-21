import { useSource } from './source';
import { requestView } from '@/app/request-view';
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

afterEach(() => { vi.unstubAllEnvs(); });

it.each(['limited', 'omitted'])('keeps the request readable if related work is %s', async failure => {
  const { ids, send } = useSource('core');
  const next = send.getMockImplementation()!;
  const retryAt = '2026-12-16T06:00:00Z';
  send.mockImplementation(async (input, init) => {
    if (!String(input).includes('/requests/related')) return next(input, init);
    return failure === 'limited'
      ? Response.json({ error: { code: 'LIMIT_REACHED', message: 'private', retryAt } }, { status: 429 })
      : Response.json({ data: { related: [] } });
  });
  render(await requestView({ place: ids.product, id: ids.request }, false));
  expect(screen.getByRole('heading', { name: /Interest rate is cut off/ })).toBeTruthy();
  expect(!!screen.queryByText(new RegExp(retryAt))).toBe(failure === 'limited');
  expect(screen.queryByText('private')).toBeNull();
});
