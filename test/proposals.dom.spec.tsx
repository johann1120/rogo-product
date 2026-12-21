import { sources, useSource } from './source';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSample } from '@/app/sample-state';
import WorkPage from '@/app/[place]/work/page';
import { resolvePlace } from '@/app/resolve';
import { StartHint } from '@/domains/work-items/features/status';
import type { Status } from '@/domains/progress/core/ports/progress';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(), redirect: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  resetSample();
});

const open: Status = { bucket: 'open', label: 'Not started', current: null, waitingOn: null, changed: null, summary: '', states: [],
  computedAt: '2026-12-21T00:00:00Z', behind: false, released: false };

it('tells the product owner who starts work that has not started', () => {
  const { rerender, container } = render(<StartHint status={{ ...open, start: 'you' }} owner />);
  expect(container.textContent).toBe('Waiting for you');
  rerender(<StartHint status={{ ...open, start: 'itself' }} owner />);
  expect(container.textContent).toBe('Starts by itself');
  rerender(<StartHint status={{ ...open, start: 'you' }} owner={false} />);
  expect(container.textContent).toBe('');
  rerender(<StartHint status={{ ...open, start: 'you', held: true }} owner />);
  expect(container.textContent).toBe('');
});

describe.each(sources)('%s proposals', data => {
  async function page(role: 'owner' | 'requester' | 'viewer') {
    const { ids } = useSource(data, role);
    render(await WorkPage({ params: Promise.resolve({ place: ids.product }) }));
    return ids;
  }

  it.each(['requester', 'viewer'] as const)('shows no Proposed filter to a %s', async role => {
    await page(role);
    expect(screen.queryByRole('button', { name: /^Proposed/ })).toBeNull();
  });

  it('lists the proposals for the product owner and accepts one as a request', async () => {
    const ids = await page('owner');
    const user = userEvent.setup();
    const pill = screen.getByRole('button', { name: 'Proposed 3' });
    await user.click(pill);
    expect(pill.getAttribute('aria-pressed')).toBe('true');
    const list = screen.getByRole('list', { name: 'Proposed work' });
    const rows = within(list).getAllByRole('listitem').filter(item => item.parentElement === list);
    expect(rows[0]!.textContent).toMatch(/From .+ in .+ on /);
    await user.click(within(rows[0]!).getByRole('button', { name: 'Accept' }));
    expect((await within(rows[0]!).findByText(/^Accepted as/)).textContent).toBeTruthy();
    const filed = within(rows[0]!).getByRole('link', { name: /RQ-/ }).getAttribute('href')!;
    const { work } = await resolvePlace(ids.product);
    expect((await work.request(filed.split('/').at(-1)!)).status.bucket).toBe('open');
  });

  it('declines only after the owner confirms', async () => {
    await page('owner');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Proposed 3' }));
    const list = screen.getByRole('list', { name: 'Proposed work' });
    const row = within(list).getAllByRole('listitem').filter(item => item.parentElement === list)[1]!;
    await user.click(within(row).getByRole('button', { name: 'Decline' }));
    let confirm = within(row).getByRole('group', { name: /Confirm decline/ });
    expect(confirm.textContent).toContain('gone for good');
    expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: 'Keep it' }));
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(within(row).getByRole('button', { name: 'Decline' }));
    await user.keyboard('{Enter}');
    confirm = within(row).getByRole('group', { name: /Confirm decline/ });
    await user.click(within(confirm).getByRole('button', { name: 'Decline' }));
    expect(await within(row).findByText('Declined.')).toBeTruthy();
  });

  it('accepts into another project from the menu', async () => {
    await page('owner');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Proposed 3' }));
    const list = screen.getByRole('list', { name: 'Proposed work' });
    const row = within(list).getAllByRole('listitem').filter(item => item.parentElement === list)[0]!;
    await user.click(within(row).getByRole('button', { name: 'Accept into…' }));
    const menu = within(row).getByRole('group', { name: /into another project/ });
    await user.click(within(menu).getAllByRole('button')[0]!);
    expect(await within(row).findByText(/^Accepted as/)).toBeTruthy();
  });
});
