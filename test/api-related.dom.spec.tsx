import { extensions } from '@/app/extensions';
import { useSource } from './source';
import { requestView } from '@/app/request-view';
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { pageRows, resolvePlace } from '@/app/resolve';
import { WorkList } from '@/domains/work-items/features/list/work-list';
import { SiteError } from '@/shared/primitives/errors';
import { defaults } from '@/domains/work-items/core/ports/settings';

it('renders 61 cold rows with sparse matches and stops at the first limit', async () => {
  const { work, areas, progress, place } = await resolvePlace();
  const { rows: [row] } = await work.list();
  const rows = Array.from({ length: 61 }, (_, id) => ({ ...row!, id: String(id) }));
  const retryAt = '2026-12-16T03:00:00Z';
  const related = vi.fn(work.related).mockResolvedValueOnce({}).mockRejectedValue(new SiteError('LIMIT_REACHED', undefined, retryAt));
  const page = await pageRows({ ...work, list: async () => ({ rows, olderDone: null }), related });
  expect(related.mock.calls.map(([batch]) => batch.length)).toEqual([20, 20]);
  expect(Object.keys(page.similar)).toHaveLength(61);
  render(<WorkList labels={extensions(place)} {...page} areas={areas} projects={[]} area={null} initial={defaults} place={place.key}
    stations={await progress.stations()} olderAction={vi.fn()} saveAction={vi.fn()} />);
  expect(screen.getAllByRole('button', { name: / 61$/ })).toHaveLength(2);
  expect(screen.getByText(new RegExp(retryAt))).toBeTruthy();
});

it('batches the final row and propagates failures unrelated to limits', async () => {
  const { work } = await resolvePlace();
  const { rows: [row] } = await work.list();
  const rows = Array.from({ length: 61 }, (_, id) => ({ ...row!, id: String(id) }));
  const related = vi.fn(work.related).mockResolvedValue({});
  const port = { ...work, list: async () => ({ rows, olderDone: null }), related };
  await pageRows(port);
  expect(related.mock.calls.map(([batch]) => batch.length)).toEqual([20, 20, 20, 1]);
  related.mockRejectedValueOnce(new SiteError('NOT_ALLOWED'));
  await expect(pageRows(port)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});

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
