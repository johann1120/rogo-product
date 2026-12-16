import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { listSource } from '@/app/resolve';
import { renderList } from './list-fixture';

it('counts Everyone and Mine across scopes without narrowing counts by words', async () => {
  const user = userEvent.setup();
  await renderList();
  const scopes = within(screen.getByRole('group', { name: 'Show' }));
  const names = () => scopes.getAllByRole('button').map(button => button.textContent);
  expect(names()).toEqual(['In flight 12', 'Not started 9', 'Done 15', 'All 36']);
  await user.click(scopes.getByText('All'));
  await user.type(screen.getByRole('searchbox'), 'Badge');
  expect(screen.getByText(/“new” badge/)).toBeTruthy();
  expect(screen.queryByText(/monthly fee/)).toBeNull();
  expect(names().at(-1)).toBe('All 36');
  await user.click(screen.getByText('Mine'));
  expect(names()).toEqual(['In flight 2', 'Not started 1', 'Done 2', 'All 5']);
  await user.click(scopes.getByText('Done'));
  expect(screen.getByRole('status').textContent).toContain('No work matches');
});

it('uses the creator flag for Mine and offers a way out of an empty scope', async () => {
  const user = userEvent.setup();
  await renderList({ rows: (await listSource()).rows.map(row => ({ ...row, creator: null })) });
  await user.click(screen.getByText('Mine'));
  expect(screen.getByRole('status').textContent).toContain('Nothing of yours');
  await user.click(screen.getByText('Show everyone’s work'));
  expect(screen.getByText(/Interest rate is cut/)).toBeTruthy();
});

it('keeps the current selection usable when it cannot be saved', async () => {
  await renderList({ saveAction: async () => { throw new Error('Unavailable'); } });
  await userEvent.click(screen.getByText('Mine'));
  expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t remember');
  expect(screen.getByRole('button', { name: 'All 5' })).toBeTruthy();
});

it('pages through completed work beyond the 90 day window', async () => {
  await renderList();
  await userEvent.click(screen.getByText('Done'));
  await userEvent.click(screen.getByText('Show older'));
  expect(await screen.findByText('Rounded amounts')).toBeTruthy();
  expect(screen.queryByText('Show older')).toBeNull();
});
