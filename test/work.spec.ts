import { expect, it } from 'vitest';
import type { Row } from '../src/domains/work-items/core/ports/work';
import { toggleArea, selection, unassigned } from '../src/domains/work-items/core/services/areas';
import { compareRows, counts, filterWork, rowArea, rowShows, search } from '../src/domains/work-items/core/services/list';
import { defaults } from '../src/domains/work-items/core/ports/settings';
import { relatedWork } from '../src/domains/work-items/core/services/related';

const root = { ...unassigned, id: 'a', name: 'First', ancestors: [] };
const child = { ...unassigned, id: 'b', name: 'Child', ancestors: ['a'] };
const leaf = { ...unassigned, id: 'c', name: 'Leaf', ancestors: ['a', 'b'] };
const other = { ...unassigned, id: 'z', name: 'Last', ancestors: [] };
const tree = [root, child, leaf, { ...leaf, id: 'd' }, { ...child, id: 'e' }, other];
const row: Row = {
  id: '1', number: null, title: 'New rate', creator: { id: '1', name: 'Alex', me: true }, kind: 'Bug', areas: ['c', 'z'], projectIds: [], functionalAreas: [],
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

it('orders waiting work first, then by change, without mutating input', () => {
  const rows = [row, { ...row, id: '2', status: { ...row.status, changed: '2026-12-01' } },
    { ...row, id: '3', status: { ...row.status, waitingOn: 'you' as const } }];
  expect([...rows].sort(compareRows).map(r => r.id)).toEqual(['3', '2', '1']);
  expect(rows[0]).toBe(row);
});

it('names a row’s areas below the picked area, or the picked area itself', () => {
  expect(rowArea(row, tree, null)).toBe('First / Child / Leaf, Last');
  expect(rowArea(row, tree, 'a')).toBe('Child / Leaf');
  expect(rowArea(row, tree, 'c')).toBe('Leaf');
  expect(rowArea({ ...row, areas: [] }, tree, null)).toBe('No area yet');
});

it('matches projects and functional area labels in the words filter', () => {
  const projects = [{ projectId: 'p', name: 'Card app', areas: [{ key: 'k', label: 'Card layout' }, { key: 'x', label: 'Search' }] }];
  const placed = { ...row, projectIds: ['p'], functionalAreas: [{ projectId: 'p', key: 'k' }] };
  expect(search([placed, row], tree, 'all', 'card app', projects)).toEqual([placed]);
  expect(search([placed, row], tree, 'all', 'layout', projects)).toEqual([placed]);
  expect(search([placed, row], tree, 'all', 'search', projects)).toEqual([]);
});

it('says what a row shows in each mode', () => {
  const every = { title: true, area: true, status: true, updated: true };
  expect(rowShows(defaults)).toEqual(every);
  expect(rowShows({ ...defaults, density: 'Condensed' })).toEqual(every);
  expect(rowShows({ ...defaults, view: 'Line' })).toEqual({ ...every, updated: false });
  expect(rowShows({ ...defaults, view: 'Line', density: 'Condensed' })).toEqual({ ...every, updated: false });
});

it('finds similar work first, then other active neighbours in any linked area once', () => {
  const nearby = { ...row, id: '2', title: 'Pricing' };
  const similar = { ...nearby, id: '3' };
  const past = { ...nearby, id: '4', status: { ...row.status, bucket: 'done' as const } };
  expect(relatedWork('1', [row, nearby, similar, past], { 1: 'x', 3: 'x' }))
    .toEqual({ similar: ['3'], nearby: ['2'] });
});
