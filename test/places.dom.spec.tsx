import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { sampleIdentity, type Profile } from '@/platform/authentication/sample';
import { Shell } from '@/platform/shell/shell';
import { PageState } from '@/app/page-state';
import { resolvePlace } from '@/app/resolve';
import { SiteError } from '@/shared/primitives/errors';
import Request from '@/app/[place]/work/[id]/page';

async function shell(profile: Profile, key?: string) {
  const identity = sampleIdentity(profile);
  const { place, me } = await resolvePlace(key, identity);
  const change = vi.fn(async (key: string) => identity.remember((await resolvePlace(key, identity)).place));
  render(<Shell talk={<button>Ask the agent</button>} place={place} me={me} change={change}>Work</Shell>);
  return { change, identity };
}

it.each([
  ['viewer', false, false], ['requester', true, false], ['owner', true, true],
] as const)('offers the controls for %s', async (role, create, manage) => {
  await shell(role);
  expect(!!screen.queryByText('New request')).toBe(create);
  expect(!!screen.queryByText('Ask the agent')).toBe(create);
  expect(!!screen.queryByText('Manage areas')).toBe(manage);
});

it('remembers a switch, keeps another tab scoped and recovers from a revoked place', async () => {
  const { identity, change } = await shell('mixed');
  await userEvent.click(screen.getByRole('button', { name: 'Nexus Visuals' }));
  expect(screen.getByText('Current place')).toBeTruthy();
  expect(screen.getByText('Northwind').getAttribute('href')).toBe('https://northwind.example/');
  await userEvent.click(screen.getByRole('button', { name: 'Catalog' }));
  expect(change).toHaveBeenCalledWith('catalog', expect.any(FormData));
  const current = await resolvePlace(undefined, identity);
  expect(current.place.key).toBe('catalog');
  expect(current.place.can.canCreate).toBe(false);
  expect((await resolvePlace('visuals', identity)).place.can.canCreate).toBe(true);
  const revoked = { ...identity, current: async () => ({ ...current.me, places: [current.me.places[0]!] }) };
  expect((await resolvePlace(undefined, revoked)).place.key).toBe('visuals');
  await expect(resolvePlace('catalog', revoked)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

it('shows a project-only member only their project', async () => {
  const { identity } = await shell('project');
  await userEvent.click(screen.getByRole('button', { name: /Nexus Visuals.*Studio/ }));
  expect(screen.queryByText('Mobile')).toBeNull();
  await expect(resolvePlace('visuals', identity)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

it('renders the same missing request when a project excludes it', async () => {
  const page = (id: string) => Request({ params: Promise.resolve({ place: 'visuals~mobile', id }) });
  const view = render(await page('RQ-128'));
  const missing = view.container.innerHTML;
  expect(missing).toContain('No such request');
  view.rerender(await page('unknown'));
  expect(view.container.innerHTML).toBe(missing);
});

it('shows the time of a lagging status or an unavailable read without exposing raw errors', async () => {
  const view = render(await Request({ params: Promise.resolve({ place: 'catalog', id: 'languages' }) }));
  expect(screen.getByText(/Not up to date/).textContent).toContain('10:15');
  expect(screen.getAllByRole('list', { name: 'Workflow' })).toHaveLength(2);
  view.rerender(<PageState error={new SiteError('UNAVAILABLE', 'internal details')} />);
  expect(screen.getByRole('status').textContent).toContain('UTC');
  expect(view.container.textContent).not.toContain('internal details');
});
