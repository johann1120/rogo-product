import { extensions } from '@/app/extensions';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { Shell } from '@/platform/shell/shell';

it('links back to Work, shows the current place and has one footer', async () => {
  const { place, me } = await resolvePlace();
  render(<Shell {...extensions(place)} place={place} me={me} change={async () => {}}>Work</Shell>);
  expect(screen.getByRole('contentinfo').textContent).toBe('© Shyfox AI LLC');
  expect(screen.getByRole('link', { name: 'Rogo Product' }).getAttribute('href')).toBe('/visuals/work');
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Nexus Visuals' }));
  expect(screen.getByRole('group', { name: 'Your places' }).textContent).toContain('Current place');
  await user.click(screen.getByRole('main'));
  expect(screen.queryByRole('group')).toBeNull();
});
