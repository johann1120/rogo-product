import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { listSource } from '@/app/resolve';
import { defaults } from '@/domains/work-items/core/ports/settings';
import { renderList } from './list-fixture';

it('names work needing me even when Mine, area, scope and words all exclude it', async () => {
  const { rows } = await listSource();
  const row = { ...rows[0]!, id: 'other', creator: { id: 'other', me: false, name: 'Other' },
    status: { ...rows[0]!.status, waitingOn: 'you' as const } };
  await renderList({ rows: [row], initial: { ...defaults, who: 'Mine', areas: ['none'] } });
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Done 0' }));
  await user.type(screen.getByRole('searchbox'), 'unrelated');
  const notice = within(screen.getByRole('complementary', { name: 'Needs your answer' }));
  expect(notice.getByRole('link', { name: row.title }).getAttribute('href')).toBe('/visuals/work/other#questions');
  expect(notice.getByRole('link').hasAttribute('title')).toBe(false);
  expect(screen.queryByRole('table')).toBeNull();
});
