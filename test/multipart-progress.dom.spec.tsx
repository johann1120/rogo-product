import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { sources, useSource } from './source';
import { requestView } from '@/app/request-view';

it.each(sources)('shows the overall status and both parts before opening a history on %s', async source => {
  const { ids } = useSource(source);
  render(await requestView({ place: ids.product, id: ids.multipart }, false));
  expect(screen.getByText('The download needs the monthly totals first.', { selector: '.lead' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Calculate monthly totals' })).toBeTruthy();
  const later = within(screen.getByRole('region', { name: 'Download a statement' }));
  expect(later.getByText('Waits for Calculate monthly totals')).toBeTruthy();
  expect(document.querySelector('.request-parts > section > details[open]')).toBeNull();
  await userEvent.click(later.getByText('View progress'));
  expect(later.getByRole('list', { name: 'Workflow' })).toBeTruthy();
  expect(document.querySelectorAll('.request-parts > section > details[open]')).toHaveLength(1);
  expect(later.getByText('View progress').closest('details')?.open).toBe(true);
});
