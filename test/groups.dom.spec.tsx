import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderList } from './list-fixture';
import { defaults } from '@/domains/work-items/core/ports/settings';

it('shows each chosen location, counts a shared request once and folds only one group', async () => {
  const user = userEvent.setup();
  await renderList({ initial: { ...defaults, areas: ['cards', 'fields'] } });
  expect(screen.getAllByText('Cards')).toHaveLength(1);
  expect(screen.getAllByText('RQ-141')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'In flight 5' })).toBeTruthy();
  const fold = screen.getByRole('button', { name: /^Product views/ });
  await user.click(fold);
  expect(fold.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getAllByText('RQ-141')).toHaveLength(1);
  await user.click(fold);
  expect(screen.getAllByText('RQ-141')).toHaveLength(2);
});

it('includes work without an area and repeats a request in both matching sub-areas', async () => {
  await renderList();
  expect(screen.getAllByText('RQ-151')).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'All 37' }));
  expect(screen.getByRole('button', { name: /No area yet/ })).toBeTruthy();
  expect(screen.getByText('RQ-155')).toBeTruthy();
});

it('chooses and saves each grouping and leaves ungrouped work flat', async () => {
  const saveAction = vi.fn(async () => {});
  await renderList({ saveAction });
  const user = userEvent.setup();
  const picker = screen.getByRole('combobox', { name: 'Group by' });
  for (const [mode, heading] of [
    ['Status', /^Held up/], ['Kind', /^Bug/], ['Asked by', /^Maria Alvarez/], ['Area', /^Mapping/],
  ] as const) {
    await user.selectOptions(picker, mode);
    expect(screen.getByRole('button', { name: heading })).toBeTruthy();
    expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, grouping: mode });
  }
  await user.selectOptions(picker, 'Nothing');
  expect(screen.queryByRole('rowheader')).toBeNull();
  expect(screen.getAllByText('RQ-141')).toHaveLength(1);
  expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, grouping: 'Nothing' });
});
