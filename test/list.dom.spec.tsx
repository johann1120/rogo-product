import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { listSource } from '@/app/resolve';
import { defaults } from '@/domains/work-items/core/ports/settings';
import { renderList } from './list-fixture';

const scopes = () => within(screen.getByRole('group', { name: 'Show' }));
const names = () => scopes().getAllByRole('button').map(button => button.getAttribute('aria-label'));
const shown = () => within(screen.getByRole('table', { name: 'Work' })).getAllByRole('link').map(link => link.textContent);
const box = (name: string, group?: string) =>
  (group ? within(screen.getByRole('group', { name: group })) : screen).getByRole<HTMLInputElement>('checkbox', { name });

it('counts Everyone and Mine across scopes without narrowing counts by words', async () => {
  const user = userEvent.setup();
  await renderList();
  expect(names()).toEqual(['In flight 13', 'Not started 9', 'Done 15', 'All 37']);
  expect(scopes().getByRole('button', { name: 'All 37' }).getAttribute('aria-pressed')).toBe('true');
  await user.type(screen.getByRole('searchbox'), 'Badge');
  expect(screen.getByText(/“new” badge/)).toBeTruthy();
  expect(screen.queryByText(/monthly fee/)).toBeNull();
  expect(names().at(-1)).toBe('All 37');
  await user.click(screen.getByText('Mine'));
  expect(names()).toEqual(['In flight 2', 'Not started 1', 'Done 2', 'All 5']);
  await user.click(scopes().getByText('Done'));
  expect(screen.getByRole('status').textContent).toContain('No work matches');
});

it('shows every status at first, remembers several chosen statuses, and All clears them', async () => {
  const user = userEvent.setup();
  const saveAction = vi.fn(async () => {});
  await renderList({ saveAction });
  const pressed = () => scopes().getAllByRole('button').filter(button => button.getAttribute('aria-pressed') === 'true')
    .map(button => button.getAttribute('aria-label'));
  expect(pressed()).toEqual(['All 37']);
  expect(screen.getByRole('table', { name: 'Work' }).querySelectorAll('tbody tr')).toHaveLength(37);
  await user.click(scopes().getByText('In flight'));
  await user.click(scopes().getByText('Not started'));
  expect(pressed()).toEqual(['In flight 13', 'Not started 9']);
  expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, show: ['flight', 'open'] });
  expect(screen.getByRole('table', { name: 'Work' }).querySelectorAll('tbody tr')).toHaveLength(22);
  await user.click(scopes().getByText('In flight'));
  expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, show: ['open'] });
  await user.click(scopes().getByText('In flight'));
  await user.click(scopes().getByText('Done'));
  expect(pressed()).toEqual(['All 37']);
  expect(saveAction).toHaveBeenLastCalledWith(defaults);
  await user.click(scopes().getByText('Done'));
  await user.click(scopes().getByText('All'));
  expect(saveAction).toHaveBeenLastCalledWith(defaults);
});

it('opens with the statuses the person chose last time', async () => {
  await renderList({ initial: { ...defaults, show: ['flight', 'open'] } });
  expect(scopes().getByRole('button', { name: 'In flight 13' }).getAttribute('aria-pressed')).toBe('true');
  expect(scopes().getByRole('button', { name: 'Not started 9' }).getAttribute('aria-pressed')).toBe('true');
  expect(scopes().getByRole('button', { name: 'All 37' }).getAttribute('aria-pressed')).toBe('false');
});

it('lists every request once in flat rows with no group headings', async () => {
  await renderList();
  await userEvent.click(scopes().getByText('All'));
  const table = within(screen.getByRole('table', { name: 'Work' }));
  expect(table.getAllByRole('rowgroup')).toHaveLength(2);
  expect(table.getAllByRole('row')).toHaveLength(38);
  expect(table.getAllByText('RQ-141')).toHaveLength(1);
  expect(table.queryAllByRole('button').filter(button => !button.getAttribute('aria-label')?.startsWith('Copy link to '))).toEqual([]);
  const row = table.getByRole('link', { name: 'Show the account fee on the card' }).closest('tr')!;
  expect(row.textContent).toContain('Product views / Cards, Mapping / Field mapping');
  expect(screen.queryByRole('complementary', { name: 'Needs your answer' })).toBeNull();
});

it('filters words over titles, area paths, project names and functional area labels', async () => {
  const user = userEvent.setup();
  await renderList();
  await user.click(scopes().getByText('All'));
  const words = screen.getByRole('searchbox', { name: 'Filter by words' });
  await user.type(words, 'Data feed');
  expect(shown()).toContain('Publish to one branch first');
  expect(shown()).not.toContain('Interest rate is cut off on narrow cards');
  await user.clear(words);
  await user.type(words, 'Compare and search');
  expect(shown()).toContain('“Kids account” does not find Child Saver');
  expect(shown()).not.toContain('Animate the rate when it changes');
  await user.clear(words);
  await user.type(words, 'Test runs');
  expect(shown()).toEqual(['Run all tests for one category', 'A test run stops at the first failure']);
  await user.clear(words);
  await user.type(words, 'nothing like this');
  await user.click(screen.getByRole('button', { name: 'Clear filter' }));
  expect(names().at(-1)).toBe('All 37');
  expect(shown()).toHaveLength(37);
});

it('filters by project and functional area, partly ticked, Not determined yet and No project', async () => {
  const user = userEvent.setup();
  await renderList();
  await user.click(scopes().getByText('All'));
  const trigger = screen.getByRole('button', { name: 'Project All' });
  await user.click(trigger);
  expect(screen.getByRole('button', { name: 'Clear' }).getAttribute('aria-disabled')).toBe('true');
  await user.click(box('Card app'));
  expect(box('Card layout', 'Card app').checked).toBe(true);
  expect(box('Not determined yet', 'Card app').checked).toBe(true);
  expect(names().at(-1)).toBe('All 19');
  await user.click(box('Card layout', 'Card app'));
  expect(box('Card app').indeterminate).toBe(true);
  expect(box('Card app').checked).toBe(false);
  expect(names().at(-1)).toBe('All 11');
  await user.click(box('Card app'));
  expect(box('Card app').checked).toBe(true);
  await user.click(box('Card app'));
  await user.click(box('Not determined yet', 'Data feed'));
  expect(shown().sort()).toEqual(['Show data gaps per category', 'Warn when a mapped field has no data']);
  await user.click(box('No project'));
  expect(shown()).toHaveLength(4);
  expect(shown()).toContain('Make everything load faster');
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Project 2 chosen' }));
  await user.click(screen.getByRole('button', { name: 'Project 2 chosen' }));
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(box('No project').checked).toBe(false);
  expect(names().at(-1)).toBe('All 37');
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Project All' })).toBe(document.activeElement);
});

it('lists the area from the address and its descendants, and keeps the area in each link', async () => {
  await renderList({ area: 'views' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Product views');
  await userEvent.click(scopes().getByText('All'));
  expect(names().at(-1)).toBe('All 12');
  const link = screen.getByRole('link', { name: 'Interest rate is cut off on narrow cards' });
  expect(link.getAttribute('href')).toBe('/visuals/work/RQ-128?area=views');
  expect(link.closest('tr')!.textContent).toContain('Cards');
  expect(link.closest('tr')!.textContent).not.toContain('Product views');
});

it('names the parent of a nested area and shows a leaf area by its own name', async () => {
  await renderList({ area: 'cards' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cards');
  expect(screen.getByText('Product views')).toBeTruthy();
  const row = screen.getByRole('link', { name: 'Interest rate is cut off on narrow cards' }).closest('tr')!;
  expect(within(row).getByText('Cards')).toBeTruthy();
});

it('lists all work without an area and links without one', async () => {
  await renderList({ area: 'gone' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Work');
  expect(screen.getByRole('link', { name: 'Interest rate is cut off on narrow cards' }).getAttribute('href'))
    .toBe('/visuals/work/RQ-128');
});

it('marks the row of the open request', async () => {
  await renderList({ selected: 'RQ-128' });
  const current = screen.getAllByRole('row').filter(row => row.getAttribute('aria-current') === 'true');
  expect(current).toHaveLength(1);
  expect(within(current[0]!).getByRole('link').textContent).toBe('Interest rate is cut off on narrow cards');
});

it('saves the Rows or Condensed choice', async () => {
  const saveAction = vi.fn(async () => {});
  await renderList({ saveAction });
  const density = within(screen.getByRole('group', { name: 'Row density' }));
  expect(density.getByRole('button', { name: 'Rows' }).getAttribute('aria-pressed')).toBe('true');
  await userEvent.click(density.getByRole('button', { name: 'Condensed' }));
  expect(saveAction).toHaveBeenLastCalledWith({ ...defaults, density: 'Condensed' });
  expect(screen.getByRole('table').getAttribute('data-density')).toBe('Condensed');
  await userEvent.click(density.getByRole('button', { name: 'Rows' }));
  expect(saveAction).toHaveBeenLastCalledWith(defaults);
});

it('drops the changed date where a status line takes its place', async () => {
  await renderList({ initial: { ...defaults, view: 'Line' } });
  expect(screen.queryByRole('columnheader', { name: 'Changed' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Line' }).getAttribute('aria-pressed')).toBe('true');
});

it('uses the creator flag for Mine and offers a way out of an empty scope', async () => {
  const user = userEvent.setup();
  await renderList({ rows: (await listSource()).rows.map(row => ({ ...row, creator: null })) });
  await user.click(screen.getByText('Mine'));
  expect(screen.getByRole('status').textContent).toContain('Nothing of yours');
  await user.click(screen.getByText('Show everyone’s work'));
  expect(screen.getByText(/Interest rate is cut/)).toBeTruthy();
});

it('keeps the current selection usable when it cannot be saved', async () => {
  await renderList({ saveAction: async () => { throw new Error('Unavailable'); } });
  await userEvent.click(screen.getByText('Mine'));
  expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t remember');
  expect(screen.getByRole('button', { name: 'All 5' })).toBeTruthy();
});

it('pages through completed work beyond the 90 day window', async () => {
  await renderList();
  await userEvent.click(scopes().getByText('Done'));
  await userEvent.click(screen.getByText('Show older'));
  expect(await screen.findByText('Rounded amounts')).toBeTruthy();
  expect(screen.queryByText('Show older')).toBeNull();
});
