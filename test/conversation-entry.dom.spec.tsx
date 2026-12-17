import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import Layout from '@/app/[place]/layout';
import New from '@/app/[place]/work/new/page';
import { resetSample } from '@/app/sample-state';
import type { ReactNode } from 'react';

vi.mock('@/app/live', async () => {
  const { Chat } = await import('@/app/chat');
  return { Live: ({ children, place }: { children: ReactNode; place: string }) => <Chat place={place}>{children}</Chat> };
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/visuals/work/new',
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));
afterEach(resetSample);

it('puts /new in the conversation from the header and keeps the manual form at the creation URL', async () => {
  const params = Promise.resolve({ place: 'visuals' });
  render(await Layout({ params, children: await New({ params }) }));
  const user = userEvent.setup();
  const box = await screen.findByLabelText<HTMLTextAreaElement>('Message');
  await waitFor(() => expect(box.disabled).toBe(false));
  await user.click(screen.getByRole('button', { name: 'New request' }));
  await waitFor(() => expect(box.value).toBe('/new '));
  expect(screen.getByLabelText('Title')).toBeTruthy();
  expect(screen.queryByText('Start conversation')).toBeNull();
  expect(screen.getByRole('group', { name: 'Conversation placement' })).toBeTruthy();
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
