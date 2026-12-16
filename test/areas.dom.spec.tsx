import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderList } from './list-fixture';
import { defaults } from '@/domains/work-items/core/ports/settings';
import { listSource } from '@/app/resolve';

it('selects a branch, deselects a grandchild and restores the remaining choices', async () => {
  const { areas } = await listSource();
  const deep = areas.map(area => area.id === 'cards' || area.id === 'detail'
    ? { ...area, ancestors: ['views', 'compare'] } : area);
  const save = vi.fn(async () => {});
  const user = userEvent.setup();
  const view = await renderList({ areas: deep, saveAction: save });
  await user.click(screen.getByRole('button', { name: 'Areas All' }));
  const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
  await user.click(box('Product views'));
  expect(box('Cards').checked).toBe(true);
  await user.click(box('Cards'));
  expect(box('Product views').indeterminate).toBe(true);
  expect(box('Compare view').indeterminate).toBe(true);
  expect(box('Detail view').checked).toBe(true);
  await user.click(box('No area yet'));
  const initial = { ...defaults, areas: ['detail', 'none'] };
  expect(save).toHaveBeenLastCalledWith(initial);
  view.unmount();
  await renderList({ areas: deep, initial });
  expect(screen.getByRole('button', { name: 'All 4' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Remove No area yet' }));
  expect(screen.getByRole('button', { name: 'All 3' })).toBeTruthy();
  const tags = within(screen.getByRole('group', { name: 'Chosen areas' }));
  await user.click(tags.getByText('Show all areas'));
  expect(screen.getByRole('button', { name: 'All 36' })).toBeTruthy();
});
