import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Edit } from '@/domains/work-items/core/ports/writes';
import { EditRequest } from '@/domains/work-items/features/edit/edit-request';
import { pageError, SiteError } from '@/shared/primitives/errors';

const initial: Edit = { title: 'Print', text: 'Print a statement', version: '1', areas: [] };

it('keeps the draft on stale saves and resets it on cancel', async () => {
  const user = userEvent.setup();
  const save = vi.fn(async () => ({ error: pageError(new SiteError('INVALID', undefined, undefined, 'stale_version')) }));
  render(<EditRequest initial={initial} areas={[]} saveAction={save} />);
  await user.click(screen.getByText('Edit request'));
  await user.type(screen.getByLabelText('Title'), ' statements');
  await user.click(screen.getByText('Save changes'));
  expect((await screen.findByRole('alert')).textContent).toContain('Reload');
  expect(screen.getByDisplayValue('Print statements')).toBeTruthy();
  await user.click(screen.getByText('Cancel'));
  await user.click(screen.getByText('Edit request'));
  expect(screen.getByDisplayValue('Print')).toBeTruthy();
});

it('keeps the operation id when retrying the same change', async () => {
  const user = userEvent.setup();
  const reload = vi.fn();
  const save = vi.fn<(id: string, input: Edit) => Promise<{ value: undefined }>>().mockResolvedValue({ value: undefined }).mockRejectedValueOnce(new Error());
  render(<EditRequest initial={initial} areas={[]} saveAction={save} reload={reload} />);
  await user.click(screen.getByText('Edit request'));
  await user.type(screen.getByLabelText('Description'), ' today');
  await user.click(screen.getByText('Save changes'));
  await user.click(screen.getByText('Save changes'));
  expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
  expect(save.mock.calls[1]?.[1]).toEqual({ ...initial, text: 'Print a statement today' });
  expect(reload).toHaveBeenCalledOnce();
});
