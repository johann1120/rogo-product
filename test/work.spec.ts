import { expect, it } from 'vitest';
import type { Row } from '../src/domains/work-items/core/ports/work';
import { toggleArea, selection, unassigned } from '../src/domains/work-items/core/services/areas';
import { counts, filterWork, search } from '../src/domains/work-items/core/services/list';
import { groupRows } from '../src/domains/work-items/core/services/groups';
import { relatedWork } from '../src/domains/work-items/core/services/related';

const root = { ...unassigned, id: 'a', name: 'First', ancestors: [] };
const child = { ...unassigned, id: 'b', name: 'Child', ancestors: ['a'] };
const leaf = { ...unassigned, id: 'c', name: 'Leaf', ancestors: ['a', 'b'] };
const other = { ...unassigned, id: 'z', name: 'Last', ancestors: [] };
const tree = [root, child, leaf, { ...leaf, id: 'd' }, { ...child, id: 'e' }, other];
const row: Row = {
  id: '1', number: null, projectId: 'x', title: 'New rate', creator: { id: '1', name: 'Alex', me: true }, kind: 'Bug', areas: ['c', 'z'],
  asked: '', text: 'Long name', 
  status: { waitingOn: null, bucket: 'flight', label: 'Ready', current: null, summary: '', changed: '', states: [], computedAt: "", behind: false, released: false },
};

it('splits a selected ancestor into surviving branches and collapses partial selection', () => {
  const remaining = toggleArea(leaf, tree, ['a', 'z']);
  expect(remaining).toEqual(['z', 'd', 'e']);
  expect(selection(child, tree, remaining)).toBe('mixed');
  expect(selection(root, tree, remaining)).toBe('mixed');
  expect(selection(leaf, tree, remaining)).toBe('clear');
  expect(toggleArea(leaf, tree, remaining)).toEqual(['z', 'a']);
  expect(toggleArea(root, tree, remaining)).toEqual(['z', 'a']);
  expect(toggleArea(unassigned, tree, ['none'])).toEqual([]);
});

it('counts once, matches ancestors at any depth and filters Mine by id', () => {
  const items = [row, { ...row, id: '2', areas: [], creator: { id: '2', name: 'Alex', me: false } }];
  expect(filterWork(items, tree, ['a', 'z'])).toEqual([row]);
  expect(filterWork(items, tree, [], true)).toEqual([row]);
  expect(filterWork(items, tree, ['none'])).toEqual([items[1]]);
  expect(counts(items)).toEqual({ flight: 2, open: 0, done: 0, all: 2 });
  expect(search(items, tree, 'all', 'LEAF long')).toEqual([row]);
  expect(search(items, tree, 'done', '')).toEqual([]);
});

it('orders by tree and then status without mutating input or leaking unrelated areas', () => {
  const rows = [row, { ...row, id: '2', areas: ['b'] }, { ...row, id: '3', status: { ...row.status, waitingOn: 'you' as const } }];
  const groups = groupRows('Area', rows, tree, ['a']);
  expect(groups.map(g => g.name)).toEqual(['First']);
  expect(groups[0]?.sections.map(s => s.name)).toEqual(['Child', 'Child / Leaf']);
  expect(groups[0]?.sections[1]?.rows.map(r => r.id)).toEqual(['3', '1']);
  expect(rows[0]).toBe(row);
  expect(groupRows('Area', [row], tree, []).length).toBe(2);
  expect(groupRows('Nothing', [row], tree, [])[0]?.name).toBe('');
});

it('finds similar work first, then other active neighbours in any linked area once', () => {
  const nearby = { ...row, id: '2', title: 'Pricing' };
  const similar = { ...nearby, id: '3' };
  const past = { ...nearby, id: '4', status: { ...row.status, bucket: 'done' as const } };
  expect(relatedWork('1', [row, nearby, similar, past], { 1: 'x', 3: 'x' }))
    .toEqual({ similar: ['3'], nearby: ['2'] });
});
