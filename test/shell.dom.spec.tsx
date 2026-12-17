import { extensions } from '@/app/extensions';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { resolvePlace } from '@/app/resolve';
import { Shell } from '@/platform/shell/shell';
import { accessSignOut, initialsOf, signOutLink } from '@/platform/authentication/sign-out';
import type { Row } from '@/domains/work-items/core/ports/work';
import { WaitingOnYou, waitingOnYou } from '@/domains/work-items/features/waiting/waiting';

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

it('lists what waits on the person in the header, linking to each request’s questions from any page', async () => {
  const { place, me } = await resolvePlace();
  const waiting = [{ id: 'RQ-133', number: 'RQ-133', title: 'Add Spanish labels to the detail view' }];
  render(<Shell {...extensions(place)} place={place} me={me} change={async () => {}}
    waiting={<WaitingOnYou place={place.key} waiting={waiting} />}>A request</Shell>);
  expect(screen.queryByRole('link', { name: 'Manage areas' })).toBeNull();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'One request waits on you' }));
  const list = screen.getByRole('group', { name: 'Waiting on you' });
  expect(within(list).getByRole('link', { name: /Add Spanish labels/ }).getAttribute('href')).toBe('/visuals/work/RQ-133#questions');
});

it('says nothing waits when nothing does, and picks only requests waiting on the person', () => {
  render(<WaitingOnYou place="visuals" waiting={[]} />);
  expect(screen.getByText('Nothing waiting on you')).toBeTruthy();
  const status = (waitingOn: 'you' | null) => ({ waitingOn }) as Row['status'];
  const rows = [{ id: 'a', number: '1', title: 'A', status: status('you') }, { id: 'b', number: '2', title: 'B', status: status(null) }] as Row[];
  expect(waitingOnYou(rows)).toEqual([{ id: 'a', number: '1', title: 'A' }]);
});

it('shows who is signed in and signs out through the sign-in service when there is one', async () => {
  const { place, me } = await resolvePlace();
  const { rerender } = render(<Shell {...extensions(place)} place={place} me={me} change={async () => {}} signOut={null}>Work</Shell>);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Signed in as Alex Chen' }));
  const account = screen.getByRole('group', { name: 'Signed in as Alex Chen' });
  expect(account.textContent).toContain('Alex Chen');
  expect(within(account).queryByRole('link', { name: 'Sign out' })).toBeNull();
  rerender(<Shell {...extensions(place)} place={place} me={me} change={async () => {}} signOut={accessSignOut}>Work</Shell>);
  expect(within(screen.getByRole('group', { name: 'Signed in as Alex Chen' })).getByRole('link', { name: 'Sign out' })
    .getAttribute('href')).toBe('/cdn-cgi/access/logout');
});

it('offers sign out only for a request that came through the sign-in service, and makes initials', () => {
  expect(signOutLink(new Headers({ 'cf-access-jwt-assertion': 'token' }))).toBe(accessSignOut);
  expect(signOutLink(new Headers())).toBeNull();
  expect([initialsOf('Alex Chen'), initialsOf('maria.alvarez@example.com'), initialsOf('Tom'), initialsOf(' ')])
    .toEqual(['AC', 'MA', 'T', '?']);
});
