import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { renderRequest } from './request-fixture';

it('opens and closes a station and an activity, including decisions and skipped work', async () => {
  await renderRequest('RQ-128');
  const user = userEvent.setup();
  const design = screen.getByText('Design', { selector: 'strong' }).closest('details')!;
  expect(design.open).toBe(false);
  await user.click(within(design).getByText('Design'));
  expect(design.open).toBe(true);
  const item = within(design).getByText('High-level design', { selector: 'summary' });
  await user.click(item);
  const detail = item.closest('details')!;
  expect(detail.open).toBe(true);
  expect(detail.textContent).toContain('It is never shortened or wrapped');
  expect(within(detail).getByText('What happened')).toBeTruthy();
  expect(within(detail).getByText('What comes next')).toBeTruthy();
  expect(within(detail).getByText('What it means for you')).toBeTruthy();
  expect(within(design).getByText('skipped')).toBeTruthy();
  await user.click(item);
  expect(detail.open).toBe(false);
  await user.click(within(design).getByText('Design'));
  expect(design.open).toBe(false);
  expect(screen.getByRole('list', { name: 'Attachments' }).textContent).toBe('child-saver-narrow.png');
  expect(screen.getByText('sent back')).toBeTruthy();
});

it('shows the two parallel checks and their product outcomes', async () => {
  await renderRequest('RQ-125');
  expect(screen.getAllByText('side by side')).toHaveLength(2);
  await userEvent.click(screen.getByText('Verification', { selector: 'summary' }));
  expect(screen.getByText(/The checks have passed/)).toBeTruthy();
});
