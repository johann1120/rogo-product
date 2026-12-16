import { afterEach, expect, it, vi } from 'vitest';
import { useSource } from './source';
import { resolvePlace } from '@/app/resolve';

afterEach(() => { vi.unstubAllEnvs(); });

it('composes the same set of ports for both sources and selects the authenticated place', async () => {
  useSource('sample');
  const sample = await resolvePlace();
  const { ids } = useSource('core');
  const actual = await resolvePlace();
  expect(actual.place.productId).toBe(ids.product);
  expect(Object.keys(actual).sort()).toEqual(Object.keys(sample).sort());
  await expect(resolvePlace(sample.place.key)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
