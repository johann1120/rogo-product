import { sources, useSource } from './source';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSample } from '@/app/sample-state';
import SettingsPage from '@/app/[place]/settings/page';
import { WorkPolicyForm } from '@/domains/work-items/features/settings/work-policy';
import type { WorkPolicy } from '@/domains/work-items/core/ports/controls';
import { pageError, SiteError } from '@/shared/primitives/errors';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(), redirect: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  resetSample();
});

const manual: WorkPolicy = { version: 3, accept: 'manual', start: 'manual', release: 'manual', paused: [] };

it('says what Automatic does and saves only a change, keeping the operation on a retry', async () => {
  const user = userEvent.setup();
  const save = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue({ value: { ...manual, version: 4, start: 'auto' } });
  render(<WorkPolicyForm initial={manual} saveAction={save} />);
  const button = screen.getByRole('button', { name: 'Save settings' });
  expect(button.hasAttribute('disabled')).toBe(true);
  const start = screen.getByRole('group', { name: 'Start' });
  await user.click(within(start).getByRole('button', { name: 'Automatic' }));
  expect(screen.getByText('Work starts by itself once its analysis finds it ready to build.')).toBeTruthy();
  await user.click(button);
  expect((await screen.findByRole('alert')).textContent).toContain('Try again');
  await user.click(button);
  expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
  expect(save.mock.calls[0]?.[1]).toEqual({ version: 3, accept: 'manual', start: 'auto', release: 'manual' });
  expect((await screen.findByRole('status')).textContent).toBe('Saved.');
});

it('shows a paused automatic mode and a stale save', async () => {
  const user = userEvent.setup();
  const save = vi.fn(async () => ({ error: pageError(new SiteError('INVALID', undefined, undefined, 'stale_version')) }));
  render(<WorkPolicyForm initial={{ ...manual, release: 'auto', paused: ['release'] }} saveAction={save} />);
  expect(screen.getByRole('note').textContent).toContain('Paused');
  await user.click(within(screen.getByRole('group', { name: 'Release' })).getByRole('button', { name: 'Manual' }));
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Reload');
});

describe.each(sources)('%s settings page', data => {
  it.each(['owner', 'requester', 'viewer'] as const)('is the product owner’s only (%s)', async role => {
    const { ids } = useSource(data, role);
    render(await SettingsPage({ params: Promise.resolve({ place: ids.product }) }));
    if (role === 'owner') {
      expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('settings');
      expect(screen.getByRole('group', { name: 'Accept proposals from Monday' })).toBeTruthy();
    } else {
      expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull();
    }
  });
});
