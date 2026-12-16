import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import AreasPage from '@/app/[place]/areas/page';
import { changeArea } from '@/app/[place]/areas/actions';
import { defaults } from '@/domains/work-items/core/ports/settings';

const stored = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => stored.get(key),
    set: (key: string, value: string) => stored.set(key, { value }),
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  stored.clear();
  resetSample();
});

const archive = { kind: 'archive', id: 'cards', version: 1, operationId: 'archive' } as const;
const page = () => AreasPage({ params: Promise.resolve({ place: 'visuals' }) });

it.each(['requester', 'viewer'])('keeps area changes unavailable to a %s even at the direct URL', async profile => {
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', profile);
  render(await page());
  expect(screen.queryByText('Manage areas')).toBeNull();
  expect((await changeArea('visuals', archive)).error?.code).toBe('NOT_ALLOWED');
  expect(revalidatePath).not.toHaveBeenCalled();
});

it('validates an owner action, then drops the archived area from Work, request detail and stored selections', async () => {
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', 'owner');
  const view = render(await page());
  expect(screen.getByText('Manage areas')).toBeTruthy();
  expect(screen.getByText('Cards')).toBeTruthy();
  expect((await changeArea('visuals', { ...archive, version: -1 })).error?.code).toBe('INVALID');
  const before = await resolvePlace('visuals');
  await before.settings.save({ ...defaults, areas: ['cards', 'detail'] });
  expect((await before.settings.read()).areas).toEqual(['cards', 'detail']);
  expect((await before.work.request('RQ-128')).areas).toEqual(['cards']);
  expect((await changeArea('visuals', archive)).error).toBeUndefined();
  expect(revalidatePath).toHaveBeenCalledWith('/visuals/areas');
  const after = await resolvePlace('visuals');
  expect((await after.settings.read()).areas).toEqual(['detail']);
  expect((await after.work.request('RQ-128')).areas).toEqual([]);
  expect((await after.work.list()).rows.find(row => row.id === 'RQ-128')?.areas).toEqual([]);
  expect((await resolvePlace('catalog')).areas.some(area => area.id === 'cards')).toBe(true);
  view.rerender(await page());
  expect(screen.queryByText('Cards')).toBeNull();
});
