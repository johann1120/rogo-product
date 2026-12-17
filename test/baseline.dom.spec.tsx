import { expect, it, vi } from 'vitest';
import { listSource } from '@/app/resolve';
import { renderList } from './list-fixture';
import { requestView } from '@/app/request-view';
import { render } from '@testing-library/react';

vi.mock('@/domains/work-items/infrastructure/requests', () => import('./original-requests'));

function copy(view: Awaited<ReturnType<typeof renderList>>) {
  const walker = document.createTreeWalker(view.container, NodeFilter.SHOW_TEXT);
  const lines: string[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent?.trim();
    if (text) lines.push(text);
  }
  view.unmount();
  return lines.join('\n');
}

it('preserves the rendered Work list and all 36 original request pages', async () => {
  const { rows } = await listSource();
  expect(rows).toHaveLength(36);
  const pages = [copy(await renderList())];
  for (const { id } of rows) pages.push(copy(render(await requestView({ id, place: 'visuals' }, false))));
  await expect(pages.join('\n\n')).toMatchFileSnapshot('./baseline.txt');
});
