import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { renderList } from './list-fixture';

afterEach(() => vi.unstubAllGlobals());

it('opens a desktop preview with at most three matches and restores focus on Escape', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const user = userEvent.setup();
  await renderList();
  const link = screen.getByRole('link', { name: /Account fee shows/ });
  await user.click(link);
  const preview = within(screen.getByRole('complementary', { name: 'Request preview' }));
  expect(preview.getByText(/A fee of zero now/)).toBeTruthy();
  expect(preview.getByText(/A fee of 0 is/)).toBeTruthy();
  expect(preview.getByRole('link', { name: 'Open request' }).getAttribute('href')).toBe('/visuals/work/RQ-142');
  const matches = within(preview.getByRole('region', { name: 'Similar requests' }));
  expect(matches.getAllByRole('link')).toHaveLength(3);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('complementary', { name: 'Request preview' })).toBeNull();
  expect(document.activeElement).toBe(link);
});

it('leaves navigation to the request intact on a phone', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await renderList();
  const link = screen.getByRole('link', { name: /Interest rate is cut/ });
  let prevented = true;
  document.addEventListener('click', event => {
    prevented = event.defaultPrevented;
    event.preventDefault();
  }, { once: true });
  await userEvent.click(link);
  expect(prevented).toBe(false);
  expect(link.getAttribute('href')).toBe('/visuals/work/RQ-128');
});
