import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderRequest } from './request-fixture';

function links(name: string) {
  const region = within(screen.getByRole('region', { name }));
  return region.getAllByRole('link').map(link => link.getAttribute('href'));
}

it('shows nearby active work across both areas separately from similar work', async () => {
  await renderRequest('RQ-141');
  const similar = links('Similar requests');
  expect(similar).toContain('/visuals/work/RQ-119');
  const nearby = links('Also in flight in these areas');
  expect(nearby).toContain('/visuals/work/RQ-128');
  expect(nearby).toContain('/visuals/work/RQ-129');
  expect(nearby).not.toContain('/visuals/work/RQ-112');
  expect(nearby).not.toContain('/visuals/work/RQ-150');
  const all = [...nearby, ...similar];
  expect(all).not.toContain('/visuals/work/RQ-141');
  expect(new Set(all).size).toBe(all.length);
});

it('includes current and past matches without duplicating a neighbour', async () => {
  await renderRequest('RQ-142');
  const similar = links('Similar requests');
  expect(similar).toEqual(expect.arrayContaining(['/visuals/work/RQ-144', '/visuals/work/RQ-101']));
  expect(links('Also in flight in these areas')).not.toContain('/visuals/work/RQ-144');
});
