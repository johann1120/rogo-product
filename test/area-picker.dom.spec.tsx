import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { AreaPicker } from '@/domains/areas/features/area-picker';
import { Navigator } from '@/domains/areas/features/navigator';
import { sampleAreas } from '@/domains/areas/infrastructure/sample';

const visited: string[] = [];

function follow(event: MouseEvent) {
  const link = (event.target as Element).closest('a');
  if (!link) return;
  event.preventDefault();
  visited.push(link.getAttribute('href')!);
}

afterEach(() => {
  visited.length = 0;
  document.removeEventListener('click', follow);
});

async function setup(selected: string | null = null) {
  document.addEventListener('click', follow);
  const tree = await sampleAreas().tree();
  render(<>
    <button type="button">Elsewhere</button>
    <AreaPicker place="visuals" tree={tree} selected={selected} rail />
  </>);
  return userEvent.setup();
}

const dialog = () => screen.queryByRole('dialog', { name: 'Switch area' });
const options = () => within(screen.getByRole('listbox', { name: 'Areas' })).getAllByRole('option');
const active = () => options().find(option => option.getAttribute('aria-selected') === 'true');

it('opens from the rail button with every area, All work first, the current one active', async () => {
  const user = await setup('cards');
  const trigger = screen.getByRole('button', { name: 'Switch area: Cards' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  await user.click(trigger);
  expect(dialog()).toBeTruthy();
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(options()[0]!.textContent).toBe('All work');
  expect(options()[0]!.getAttribute('href')).toBe('/visuals/work');
  expect(options()).toHaveLength(19);
  expect(active()?.textContent).toBe('Cards');
  expect(active()?.getAttribute('aria-current')).toBe('page');
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Find an area' }));
});

it('opens with ⌘J and Ctrl+J from anywhere on the page and closes with Escape, returning focus', async () => {
  const user = await setup();
  const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
  elsewhere.focus();
  await user.keyboard('{Meta>}j{/Meta}');
  expect(dialog()).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(elsewhere);
  await user.keyboard('{Control>}j{/Control}');
  expect(dialog()).toBeTruthy();
  expect(active()?.textContent).toBe('All work');
  await user.keyboard('{Control>}j{/Control}');
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(elsewhere);
});

it('moves with the arrow keys and opens the active area with Enter', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Switch area: All work' }));
  const input = screen.getByRole('combobox', { name: 'Find an area' });
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(active()?.textContent).toBe('Cards');
  expect(input.getAttribute('aria-activedescendant')).toBe(active()?.id);
  await user.keyboard('{ArrowUp}');
  expect(active()?.textContent).toBe('Product views');
  await user.keyboard('{Enter}');
  expect(visited).toEqual(['/visuals/work?area=views']);
  expect(dialog()).toBeNull();
});

it('filters by path with the same rule as the navigator and picks the match', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Switch area: All work' }));
  await user.keyboard('mapping ch');
  expect(options().map(option => option.textContent)).toEqual(['Mapping / Mapping checks']);
  await user.keyboard('{Enter}');
  expect(visited).toEqual(['/visuals/work?area=checks']);
  await user.click(screen.getByRole('button', { name: 'Switch area: All work' }));
  await user.keyboard('zebra');
  expect(screen.getByText('No area matches')).toBeTruthy();
});

it('closes when the person clicks outside and follows a clicked area link', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Switch area: All work' }));
  await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
  expect(dialog()).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Switch area: All work' }));
  await user.click(screen.getByRole('option', { name: 'Speech matching' }));
  expect(visited).toEqual(['/visuals/work?area=speech']);
  expect(dialog()).toBeNull();
});

it('is reachable by ⌘J from the open navigator and from its rail', async () => {
  document.addEventListener('click', follow);
  const user = userEvent.setup();
  render(<Navigator place="visuals" tree={await sampleAreas().tree()} selected="motion" canManage={false} />);
  await user.keyboard('{Meta>}j{/Meta}');
  expect(active()?.textContent).toBe('Motion');
  await user.keyboard('{Escape}');
  expect(dialog()).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Collapse areas' }));
  await user.click(screen.getByRole('button', { name: 'Switch area: Motion' }));
  await user.keyboard('{ArrowDown}{Enter}');
  expect(visited).toEqual(['/visuals/work?area=mapping']);
});
