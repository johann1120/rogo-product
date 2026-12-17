import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import Layout from '@/app/[place]/layout';
import New from '@/app/[place]/work/new/page';
import { Discuss } from '@/domains/assistant/features/talk';
import type { ReactNode } from 'react';

vi.mock('@/app/live', () => ({ Live: ({ children }: { children: ReactNode }) => children }));

it('opens a conversation from Work and from the original creation URL', async () => {
  const open = vi.fn();
  const params = Promise.resolve({ place: 'visuals' });
  render(<Discuss.Provider value={open}>{await Layout({ params, children: await New({ params }) })}</Discuss.Provider>);
  const user = userEvent.setup();
  for (const name of ['New request', 'Start conversation']) {
    await user.click(screen.getByRole('button', { name }));
    expect(open).toHaveBeenLastCalledWith({ kind: 'product', id: 'visuals' });
  }
  expect(open).toHaveBeenCalledTimes(2);
  expect(screen.queryByLabelText('Title')).toBeNull();
});

it('shows request links and status in the embedded view with editing outside the frame', async () => {
  const { default: Embed } = await import('@/app/embed/[place]/work/page');
  render(await Embed({ params: Promise.resolve({ place: 'visuals' }) }));
  const links = screen.getAllByRole('link');
  expect(links.length).toBeGreaterThan(1);
  expect(links.every(link => link.getAttribute('target') === '_blank')).toBe(true);
  expect(screen.getAllByText('Not started').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button')).toBeNull();
});
