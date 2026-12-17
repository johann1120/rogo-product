import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { changeArea } from '@/app/area-actions';
import { Navigator, type NavLayout } from '@/domains/areas/features/navigator';
import type { AreaChange } from '@/domains/areas/core/ports/area-writes';
import { createAreaState, managedAreas } from '@/domains/areas/infrastructure/sample';
import { defaults } from '@/domains/work-items/core/ports/settings';
import { attempt } from '@/shared/primitives/errors';
import { operations } from '@/shared/primitives/operations';

const stored = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => stored.get(key),
    set: (key: string, value: string) => stored.set(key, { value }),
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  stored.clear();
  resetSample();
});

async function setup({ depth = 2, canManage = true, selected = null as string | null } = {}) {
  const port = managedAreas(createAreaState(undefined, depth), true, operations(new Map(), 'p1', 'visuals'), () => {});
  const submitted: AreaChange[] = [];
  const layouts: NavLayout[] = [];
  const props = { place: 'visuals', selected, canManage, onLayout: (next: NavLayout) => layouts.push(next) };
  async function changeAction(command: AreaChange) {
    submitted.push(command);
    return attempt(async () => {
      await port.writes.apply(command);
      view.rerender(<Navigator {...props} tree={await port.read.tree()} changeAction={changeAction} />);
    });
  }
  const view = render(<Navigator {...props} tree={await port.read.tree()} changeAction={changeAction} />);
  return { port, submitted, layouts, view, user: userEvent.setup() };
}

const areas = () => within(screen.getByRole('navigation', { name: 'Areas' }));

it('lists All work first, then the areas as links to the work list, and marks the current one', async () => {
  await setup({ selected: 'cards' });
  const links = areas().getAllByRole('link');
  expect(links[0]!.textContent).toBe('All work');
  expect(links[0]!.getAttribute('href')).toBe('/visuals/work');
  expect(links.slice(1, 3).map(link => link.textContent)).toEqual(['Product views', 'Cards']);
  const cards = areas().getByRole('link', { name: 'Cards' });
  expect(cards.getAttribute('href')).toBe('/visuals/work?area=cards');
  expect(cards.getAttribute('aria-current')).toBe('page');
  expect(links[0]!.getAttribute('aria-current')).toBeNull();
  expect(areas().getAllByRole('link').filter(link => link.getAttribute('aria-current'))).toHaveLength(1);
});

it('marks All work when no area is picked', async () => {
  await setup();
  expect(areas().getByRole('link', { name: 'All work' }).getAttribute('aria-current')).toBe('page');
});

it('folds and unfolds a branch', async () => {
  const { user } = await setup();
  const branch = screen.getByRole('button', { name: 'Subareas of Product views' });
  expect(branch.getAttribute('aria-expanded')).toBe('true');
  await user.click(branch);
  expect(branch.getAttribute('aria-expanded')).toBe('false');
  expect(areas().queryByRole('link', { name: 'Cards' })).toBeNull();
  expect(areas().getByRole('link', { name: 'Conversation' })).toBeTruthy();
  await user.click(branch);
  expect(areas().getByRole('link', { name: 'Cards' })).toBeTruthy();
});

it('finds an area by its path and says when nothing matches', async () => {
  const { user } = await setup();
  const find = screen.getByRole('textbox', { name: 'Find an area' });
  await user.type(find, 'views / c');
  expect(areas().getAllByRole('link').map(link => link.textContent))
    .toEqual(['All work', 'Product views / Cards', 'Product views / Compare view']);
  await user.clear(find);
  await user.type(find, 'zebra');
  expect(screen.getByText('No area matches')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(areas().getByRole('link', { name: 'Speech matching' })).toBeTruthy();
});

it('offers no area changes without the permission or an action', async () => {
  const { view } = await setup({ canManage: false });
  expect(screen.queryByRole('button', { name: /^(Edit|Add area under) / })).toBeNull();
  view.unmount();
  const port = managedAreas(createAreaState(undefined, 0), true, operations(new Map(), 'p1', 'visuals'), () => {});
  render(<Navigator place="visuals" tree={await port.read.tree()} selected={null} canManage />);
  expect(screen.queryByRole('button', { name: 'Add top-level area' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit Cards' })).toBeNull();
});

it.each([1, 2])('shows Add only where the tree allows it at depth %i', async depth => {
  await setup({ depth });
  expect(screen.queryByRole('button', { name: 'Add top-level area' })).toBeNull();
  expect(!!screen.queryByRole('button', { name: 'Add area under Product views' })).toBe(depth === 1);
  expect(screen.getByRole('button', { name: 'Add area under Cards' })).toBeTruthy();
});

it('adds a top-level area when the tree allows it', async () => {
  const { user } = await setup({ depth: 0 });
  await user.click(screen.getByRole('button', { name: 'Add top-level area' }));
  await user.type(screen.getByLabelText('Area name'), 'Billing');
  await user.click(screen.getByRole('button', { name: 'Add area' }));
  expect(await screen.findByText('Area added.')).toBeTruthy();
  expect(areas().getByRole('link', { name: 'Billing' })).toBeTruthy();
});

it('creates, renames, moves and archives in place with the current versions', async () => {
  const { port, submitted, user } = await setup();
  const click = (name: string) => user.click(screen.getByRole('button', { name }));
  await click('Add area under Cards');
  await user.type(screen.getByLabelText('Area name'), 'Travel cards');
  await click('Add area');
  expect(await screen.findByText('Area added.')).toBeTruthy();
  expect(areas().getByRole('link', { name: 'Travel cards' })).toBeTruthy();
  await click('Edit Travel cards');
  await user.clear(screen.getByLabelText('Area name'));
  await user.type(screen.getByLabelText('Area name'), 'Overseas cards');
  await click('Save changes');
  expect(await screen.findByText('Area renamed.')).toBeTruthy();
  await click('Edit Overseas cards');
  await click('Move');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Move under' }), 'detail');
  await click('Save changes');
  expect(await screen.findByText('Area moved.')).toBeTruthy();
  const child = (await port.read.tree()).areas.find(area => area.name === 'Overseas cards')!;
  expect(child.ancestors).toEqual(['views', 'detail']);
  await click('Edit Overseas cards');
  await click('Archive');
  await click('Archive area');
  expect(await screen.findByText('Area archived.')).toBeTruthy();
  expect(areas().queryByRole('link', { name: 'Overseas cards' })).toBeNull();
  expect(submitted.map(change => change.version)).toEqual([1, 1, 2, 3]);
  expect(new Set(submitted.map(change => change.operationId)).size).toBe(4);
});

it('shows a refused change, keeps the draft and lets the owner cancel by keyboard', async () => {
  const { port, user } = await setup();
  const edit = screen.getByRole('button', { name: 'Edit Cards' });
  await user.click(edit);
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Area name' });
  expect(document.activeElement).toBe(input);
  await user.type(input, ' draft');
  await port.writes.apply({ kind: 'rename', id: 'cards', version: 1, name: 'Plans', operationId: 'other' });
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect((await screen.findByRole('alert')).textContent).toBe('This has changed since you opened it. Reload to see the latest version.');
  expect(input.value).toBe('Cards draft');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('textbox', { name: 'Area name' })).toBeNull();
  expect(document.activeElement).toBe(edit);
});

it('returns focus to the heading when the edited area is gone', async () => {
  const { user } = await setup();
  await user.click(screen.getByRole('button', { name: 'Edit Cards' }));
  await user.click(screen.getByRole('button', { name: 'Archive' }));
  await user.click(screen.getByRole('button', { name: 'Archive area' }));
  expect(await screen.findByText('Area archived.')).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Areas' }));
});

it('collapses to a rail and expands again, reporting each layout', async () => {
  const { layouts, user } = await setup({ selected: 'cards' });
  await user.click(screen.getByRole('button', { name: 'Collapse areas' }));
  expect(screen.queryByRole('navigation', { name: 'Areas' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Switch area: Cards' })).toBeTruthy();
  const show = screen.getByRole('button', { name: 'Show areas' });
  expect(document.activeElement).toBe(show);
  await user.click(show);
  expect(screen.getByRole('navigation', { name: 'Areas' })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Collapse areas' }));
  expect(layouts).toEqual([{ open: false, width: 260 }, { open: true, width: 260 }]);
});

it('starts from the given layout and follows it when the shell changes it', async () => {
  const port = managedAreas(createAreaState(), true, operations(new Map(), 'p1', 'visuals'), () => {});
  const tree = await port.read.tree();
  const view = render(<Navigator place="visuals" tree={tree} selected={null} canManage={false} open={false} width={300} />);
  expect(screen.getByRole('button', { name: 'Show areas' })).toBeTruthy();
  view.rerender(<Navigator place="visuals" tree={tree} selected={null} canManage={false} open width={2000} />);
  expect(screen.getByRole('separator', { name: 'Resize areas' }).getAttribute('aria-valuenow')).toBe('960');
});

it('resizes by keyboard within 160 to 960 pixels and collapses with Enter', async () => {
  const { layouts, user } = await setup();
  const splitter = screen.getByRole('separator', { name: 'Resize areas' });
  splitter.focus();
  await user.keyboard('{ArrowRight}');
  expect(splitter.getAttribute('aria-valuenow')).toBe('276');
  await user.keyboard('{End}{ArrowRight}');
  expect(splitter.getAttribute('aria-valuenow')).toBe('960');
  await user.keyboard('{Home}{ArrowLeft}');
  expect(splitter.getAttribute('aria-valuenow')).toBe('160');
  expect(layouts.at(-1)).toEqual({ open: true, width: 160 });
  for (let i = 0; i < 60; i++) fireEvent.keyDown(splitter, { key: 'ArrowRight' });
  expect(splitter.getAttribute('aria-valuenow')).toBe('960');
  await user.keyboard('{Enter}');
  expect(screen.getByRole('button', { name: 'Show areas' })).toBeTruthy();
  expect(layouts.at(-1)).toEqual({ open: false, width: 960 });
});

it('resizes by drag and reports the width once it ends', async () => {
  const { layouts } = await setup();
  const splitter = screen.getByRole('separator', { name: 'Resize areas' });
  fireEvent.pointerDown(splitter, { clientX: 260, pointerId: 1 });
  fireEvent.pointerMove(splitter, { clientX: 330, pointerId: 1 });
  expect(splitter.getAttribute('aria-valuenow')).toBe('330');
  expect(layouts).toEqual([]);
  fireEvent.pointerUp(splitter, { clientX: 330, pointerId: 1 });
  expect(layouts).toEqual([{ open: true, width: 330 }]);
  fireEvent.pointerDown(splitter, { clientX: 330, pointerId: 1 });
  fireEvent.pointerMove(splitter, { clientX: 2000, pointerId: 1 });
  fireEvent.pointerUp(splitter, { pointerId: 1 });
  expect(layouts.at(-1)).toEqual({ open: true, width: 960 });
});

it('opens as a drawer from the Areas button and closes with Escape', async () => {
  const { user } = await setup();
  await user.click(screen.getByRole('button', { name: 'Collapse areas' }));
  const button = screen.getByRole('button', { name: 'Areas' });
  await user.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Areas' }));
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('navigation', { name: 'Areas' })).toBeNull();
  expect(document.activeElement).toBe(button);
});

it.each(['requester', 'viewer'])('keeps area changes unavailable to a %s', async profile => {
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', profile);
  const archive = { kind: 'archive', id: 'cards', version: 1, operationId: 'archive' } as const;
  expect((await changeArea('visuals', archive)).error?.code).toBe('NOT_ALLOWED');
  expect(revalidatePath).not.toHaveBeenCalled();
});

it('validates an owner change, then drops the archived area from Work, request detail and stored selections', async () => {
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', 'owner');
  const archive = { kind: 'archive', id: 'cards', version: 1, operationId: 'archive' } as const;
  expect((await changeArea('visuals', { ...archive, version: -1 })).error?.code).toBe('INVALID');
  const before = await resolvePlace('visuals');
  await before.settings.save({ ...defaults, areas: ['cards', 'detail'] });
  expect((await before.work.request('RQ-128')).areas).toEqual(['cards']);
  expect((await changeArea('visuals', archive)).error).toBeUndefined();
  expect(revalidatePath).toHaveBeenCalledWith('/visuals', 'layout');
  const after = await resolvePlace('visuals');
  expect((await after.settings.read()).areas).toEqual(['detail']);
  expect((await after.work.request('RQ-128')).areas).toEqual([]);
  expect((await after.work.list()).rows.find(row => row.id === 'RQ-128')?.areas).toEqual([]);
  expect((await resolvePlace('catalog')).areas.some(area => area.id === 'cards')).toBe(true);
  render(<Navigator place="visuals" tree={after.tree} selected={null} canManage={after.place.can.canManageAreas} />);
  expect(areas().queryByRole('link', { name: 'Cards' })).toBeNull();
});
