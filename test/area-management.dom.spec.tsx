import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AreaManager } from '@/domains/areas/features/area-manager';
import type { AreaChange } from '@/domains/areas/core/ports/area-writes';
import { createAreaState, managedAreas } from '@/domains/areas/infrastructure/sample';
import { attempt } from '@/shared/primitives/errors';
import { operations } from '@/shared/primitives/operations';

async function setup(depth = 2) {
  const port = managedAreas(createAreaState(undefined, depth), true, operations(new Map(), 'p1', 'visuals'), () => {});
  const submitted: AreaChange[] = [];
  async function changeAction(command: AreaChange) {
    submitted.push(command);
    return attempt(async () => {
      await port.writes.apply(command);
      view.rerender(<AreaManager tree={await port.read.tree()} changeAction={changeAction} />);
    });
  }
  const view = render(<AreaManager tree={await port.read.tree()} changeAction={changeAction} />);
  return { port, submitted, user: userEvent.setup() };
}

it.each([1, 2])('shows Add only where the tree allows it at depth %i', async depth => {
  await setup(depth);
  expect(screen.queryByRole('button', { name: 'Add area' })).toBeNull();
  expect(!!screen.queryByRole('button', { name: 'Add area under Product views' })).toBe(depth === 1);
  expect(screen.getByRole('button', { name: 'Add area under Cards' })).toBeTruthy();
});

it('creates, renames, moves and archives in place with the current versions', async () => {
  const { port, submitted, user } = await setup();
  const click = (name: string) => user.click(screen.getByRole('button', { name }));
  await click('Add area under Cards');
  await user.type(screen.getByLabelText('Area name'), 'Travel cards');
  await click('Add area');
  expect(await screen.findByText('Travel cards')).toBeTruthy();
  await click('Edit Travel cards');
  await user.clear(screen.getByLabelText('Area name'));
  await user.type(screen.getByLabelText('Area name'), 'Overseas cards');
  await click('Save changes');
  await click('Edit Overseas cards');
  await click('Move');
  await user.selectOptions(screen.getByRole('combobox'), 'detail');
  await click('Save changes');
  const child = (await port.read.tree()).areas.find(area => area.name === 'Overseas cards')!;
  expect(child.ancestors).toEqual(['views', 'detail']);
  await click('Edit Overseas cards');
  await click('Archive');
  await click('Archive area');
  expect(await screen.findByText('Area archived.')).toBeTruthy();
  expect(screen.queryByText('Overseas cards')).toBeNull();
  expect(submitted.map(change => change.version)).toEqual([1, 1, 2, 3]);
  expect(new Set(submitted.map(change => change.operationId)).size).toBe(4);
});

it('keeps the draft after another writer changes the version and lets the owner cancel by keyboard', async () => {
  const { port, user } = await setup();
  const edit = screen.getByRole('button', { name: 'Edit Cards' });
  await user.click(edit);
  const input = screen.getByRole<HTMLInputElement>('textbox');
  expect(document.activeElement).toBe(input);
  await user.type(input, ' draft');
  await port.writes.apply({ kind: 'rename', id: 'cards', version: 1, name: 'Plans', operationId: 'other' });
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(input.value).toBe('Cards draft');
  expect((await port.read.tree()).areas.find(area => area.id === 'cards')?.name).toBe('Plans');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(document.activeElement).toBe(edit);
});
