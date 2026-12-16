import { StatusLine } from '@/domains/work-items/features/status';
import { resolvePlace } from '@/app/resolve';
import { sampleIdentity } from '@/platform/authentication/sample';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderList } from './list-fixture';
import { defaults } from '@/domains/work-items/core/ports/settings';

it('switches labels to lines headed with the supplied station names and remembers', async () => {
  const saveAction = vi.fn(async () => {});
  const user = userEvent.setup();
  await renderList({ saveAction, stations: ['Collect', 'Decide', 'Finish'] });
  expect(screen.getByText('Build 2/3')).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
  await user.click(screen.getByText('Line'));
  expect(screen.getByText('Collect')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Build 2\/3/ }).childElementCount).toBe(3);
  expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, view: 'Line' });
  await user.click(screen.getByText('Label'));
  expect(screen.queryByText('Collect')).toBeNull();
});

it('highlights the wait only for someone who can answer', async () => {
  for (const role of ['viewer', 'requester'] as const) {
    const { work, progress } = await resolvePlace('visuals', sampleIdentity(role));
    const row = await work.request('RQ-133');
    const view = render(<StatusLine status={row.status} stations={await progress.stations()} />);
    expect(screen.getByRole('img').getAttribute('data-tone')).toBe(role === 'viewer' ? 'green' : 'amber');
    if (role === 'viewer') {
      expect(JSON.stringify([row.status, await progress.workflows(row.id)])).not.toContain('Should Spanish');
    }
    view.unmount();
  }
});
