import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import Request from '@/app/[place]/work/[id]/page';
import { RequestSplit } from '@/domains/work-items/features/request/split';

it('opens the request below the list, marks its row and keeps the fields the row shows for CSS to hide', async () => {
  render(await Request({ params: Promise.resolve({ id: 'RQ-141', place: 'visuals' }), searchParams: Promise.resolve({ area: 'cards' }) }));
  const list = within(screen.getByRole('region', { name: 'Request list' }));
  const row = list.getAllByRole('row').find(item => item.getAttribute('aria-current') === 'true')!;
  expect(row.textContent).toContain('account fee');
  expect(within(row).getByRole('link').getAttribute('href')).toContain('area=cards');
  const opened = screen.getByRole('region', { name: 'Opened request' });
  expect(screen.getByRole('heading', { level: 1 }).getAttribute('data-row-field')).toBe('title');
  for (const field of ['title', 'area', 'status']) expect(opened.querySelector('[data-row-field=' + field + ']')).toBeTruthy();
  expect(within(opened).getByRole('link', { name: '‹ Back to Work' }).getAttribute('href')).toBe('/visuals/work?area=cards');
});

it('opens a request outside the list window with every field shown', async () => {
  render(await Request({ params: Promise.resolve({ id: 'archived', place: 'visuals' }) }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Rounded amounts');
  expect(screen.getByRole('region', { name: 'Request list' }).querySelector('[aria-current=true]')).toBeNull();
});

it('resizes, hides and shows the list by keyboard', async () => {
  const user = userEvent.setup();
  render(<RequestSplit list={<p>Rows</p>}><p>Request</p></RequestSplit>);
  const handle = screen.getByRole('separator', { name: 'Resize request list' });
  handle.focus();
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(handle.getAttribute('aria-valuenow')).toBe('384');
  await user.keyboard('{ArrowUp}{Home}');
  expect(handle.getAttribute('aria-valuenow')).toBe('120');
  await user.keyboard('{End}');
  expect(handle.getAttribute('aria-valuenow')).toBe('900');
  const region = screen.getByRole('region', { name: 'Request list' });
  await user.keyboard('{Enter}');
  expect(region.hidden).toBe(true);
  const toggle = screen.getByRole('button', { name: 'Show the list' });
  await user.click(toggle);
  expect(screen.getByRole('region', { name: 'Request list' }).hidden).toBe(false);
  expect(screen.getByRole('button', { name: 'Hide the list' }).getAttribute('aria-expanded')).toBe('true');
});
