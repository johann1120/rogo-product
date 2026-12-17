import { expect, it } from 'vitest';
import type { ProjectAreas } from '../src/domains/work-items/core/ports/work';
import {
  choices, chosenSummary, functionalArea, matchesChoice, matchesProjects, noProject, projectTerms, projectTick,
  toggleChoice, toggleProject, undetermined,
} from '../src/domains/work-items/core/services/projects';

const web: ProjectAreas = { projectId: 'web', name: 'Card app', areas: [
  { key: 'layout', label: 'Card layout' }, { key: 'search', label: 'Compare and search' },
] };
const feed: ProjectAreas = { projectId: 'feed', name: 'Data feed', areas: [{ key: 'mapping', label: 'Field mapping' }] };
const projects = [web, feed];
const layout = { projectIds: ['web'], functionalAreas: [{ projectId: 'web', key: 'layout' }] };
const webOnly = { projectIds: ['web'], functionalAreas: [] };
const both = { projectIds: ['web', 'feed'], functionalAreas: [{ projectId: 'feed', key: 'mapping' }] };
const none = { projectIds: [], functionalAreas: [] };

it('ticks every functional area of a project and Not determined yet, and unticks them together', () => {
  const all = toggleProject(web, []);
  expect(all).toEqual([functionalArea('web', 'layout'), functionalArea('web', 'search'), undetermined('web')]);
  expect(projectTick(web, all)).toBe('checked');
  expect(projectTick(feed, all)).toBe('clear');
  expect(toggleProject(web, [...all, noProject])).toEqual([noProject]);
});

it('shows a project partly ticked when some of its choices are ticked, and ticks the rest on toggle', () => {
  const some = toggleChoice(functionalArea('web', 'search'), []);
  expect(projectTick(web, some)).toBe('mixed');
  expect(projectTick(web, toggleChoice(undetermined('web'), some))).toBe('mixed');
  expect(toggleProject(web, some).sort()).toEqual(choices(web).sort());
  expect(toggleChoice(functionalArea('web', 'search'), some)).toEqual([]);
});

it('matches functional areas, Not determined yet per project and No project', () => {
  expect(matchesChoice(layout, functionalArea('web', 'layout'))).toBe(true);
  expect(matchesChoice(layout, functionalArea('web', 'search'))).toBe(false);
  expect(matchesChoice(layout, undetermined('web'))).toBe(false);
  expect(matchesChoice(webOnly, undetermined('web'))).toBe(true);
  expect(matchesChoice(both, undetermined('web'))).toBe(true);
  expect(matchesChoice(both, undetermined('feed'))).toBe(false);
  expect(matchesChoice(none, noProject)).toBe(true);
  expect(matchesChoice(webOnly, noProject)).toBe(false);
  expect(matchesChoice(none, undetermined('web'))).toBe(false);
  expect([layout, webOnly, both, none].filter(row => matchesProjects(row, []))).toHaveLength(4);
  expect([layout, webOnly, both, none].filter(row => matchesProjects(row, [functionalArea('feed', 'mapping'), noProject])))
    .toEqual([both, none]);
});

it('names what is chosen in a short summary', () => {
  expect(chosenSummary(projects, [])).toBeNull();
  expect(chosenSummary(projects, toggleProject(web, []))).toBe('Card app');
  expect(chosenSummary(projects, [functionalArea('web', 'search')])).toBe('Card app / Compare and search');
  expect(chosenSummary(projects, [undetermined('feed')])).toBe('Data feed / Not determined yet');
  expect(chosenSummary(projects, [noProject])).toBe('No project');
  expect(chosenSummary(projects, [noProject, ...toggleProject(web, [])])).toBe('2 chosen');
});

it('gives the project names and functional area labels a request belongs to', () => {
  expect(projectTerms(layout, projects)).toEqual(['Card app', 'Card layout']);
  expect(projectTerms(both, projects)).toEqual(['Card app', 'Data feed', 'Field mapping']);
  expect(projectTerms(none, projects)).toEqual([]);
});
