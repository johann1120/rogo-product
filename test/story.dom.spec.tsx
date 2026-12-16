import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { renderRequest } from './request-fixture';

it.each([
  ['RQ-128', 'Build 2/3', 'The rate gets smaller', 'Maria Alvarez', 'On the small branch screens'],
  ['RQ-119', 'Done', 'Built in 2 phases', 'Dev Patel', 'Fees are spread'],
  ['RQ-112', 'Released', 'Built in 2 phases', 'Maria Alvarez', 'Club Lloyds'],
])('tells a dated story from the same facts for %s', async (id, status, decision, name, text) => {
  await renderRequest(id);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Story' }));
  expect(screen.queryByRole('list', { name: 'Workflow' })).toBeNull();
  const story = within(screen.getByRole('list', { name: 'Story' }));
  const events = story.getAllByRole('listitem');
  expect(events[0]?.textContent).toContain(status);
  expect(events.some(event => event.textContent?.includes(decision))).toBe(true);
  expect(events.at(-2)?.textContent).toContain('Work started');
  expect(events.at(-1)?.textContent).toContain(name);
  expect(events.at(-1)?.textContent).toContain(text);
  const dates = events.map(event => event.querySelector('time')!.dateTime);
  expect(dates).toEqual([...dates].sort().reverse());
  await user.click(screen.getByRole('button', { name: 'Workflow' }));
  expect(screen.getByRole('list', { name: 'Workflow' })).toBeTruthy();
});
