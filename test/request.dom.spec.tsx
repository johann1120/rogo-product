import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderRequest } from './request-fixture';

it('shows one vertical workflow including the incomplete design during review', async () => {
  await renderRequest('RQ-141');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('account fee');
  expect(screen.getByText(/Customers ask/)).toBeTruthy();
  const workflow = screen.getByRole('list', { name: 'Workflow' });
  const stations = within(workflow).getAllByRole('listitem').filter(item => item.parentElement === workflow);
  expect(stations).toHaveLength(9);
  expect(stations[2]?.textContent).toContain('partly done');
  expect(stations[3]?.textContent).toContain('current');
  expect(stations[4]?.textContent).toContain('ahead');
  expect(screen.queryByRole('img')).toBeNull();
});

it.each(['RQ-155', 'RQ-152'])('omits workflow for unstarted work %s', async id => {
  await renderRequest(id);
  expect(screen.queryByRole('list', { name: 'Workflow' })).toBeNull();
  expect(screen.queryByText('Story')).toBeNull();
});

it('provides a return to Work for an unknown id', async () => {
  await renderRequest('unknown');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No such request');
  expect(screen.getByRole('link', { name: 'Back to Work' }).getAttribute('href')).toBe('/visuals/work');
});

it('opens a past request outside the list window', async () => {
  await renderRequest('archived');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Rounded amounts');
  expect(screen.getByText(/Asked by Unknown/)).toBeTruthy();
});
