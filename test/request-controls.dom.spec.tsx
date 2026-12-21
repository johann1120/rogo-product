import { sources, useSource } from './source';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSample } from '@/app/sample-state';
import { requestView } from '@/app/request-view';
import type { ControlResult, Controls } from '@/domains/work-items/core/ports/controls';
import { RequestControls } from '@/domains/work-items/features/request/controls';
import { pageError, SiteError } from '@/shared/primitives/errors';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(), redirect: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  resetSample();
});

const no = (reason: string) => ({ offered: false as const, reason });
const notStarted: Controls = {
  version: 'v1', start: { offered: true }, hold: { offered: true }, resume: no('It is not on hold.'),
  cancel: { offered: true }, release: no('Nothing is waiting to be released.'), held: null, preview: null,
};

it('shows the offered controls and hides a refusal that explains nothing', () => {
  render(<RequestControls initial={notStarted} act={vi.fn()} />);
  const group = screen.getByRole('region', { name: 'Controls' });
  expect(within(group).getAllByRole('button').map(button => button.textContent)).toEqual(['Start', 'Put on hold', 'Cancel request']);
  expect(screen.queryByText(/not on hold/)).toBeNull();
  expect(screen.queryByText('Release')).toBeNull();
});

it('explains a start during the analysis and a cancel after building', () => {
  render(<RequestControls initial={{ ...notStarted, start: no('The analysis is still running.'),
    cancel: no('The work is built; ask the delivery team.') }} act={vi.fn()} />);
  expect(screen.getByText(/Can’t start yet: The analysis is still running\./)).toBeTruthy();
  expect(screen.getByText(/Can’t cancel: The work is built; ask the delivery team\./)).toBeTruthy();
});

it('acts at once on hold, keeping the operation on a retry', async () => {
  const user = userEvent.setup();
  const reload = vi.fn();
  const held: ControlResult = { act: 'hold', done: ['r'], controls: { ...notStarted, version: 'v2', hold: no('It is on hold already.'),
    start: no('It is on hold. Resume it first.'), resume: { offered: true }, held: { by: 'Ada', at: '2026-12-21T10:00:00Z' } } };
  const act = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue({ value: held });
  render(<RequestControls initial={notStarted} act={act} reload={reload} />);
  await user.click(screen.getByRole('button', { name: 'Put on hold' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Try again');
  await user.click(screen.getByRole('button', { name: 'Put on hold' }));
  expect(act.mock.calls[0]).toEqual(act.mock.calls[1]);
  expect(act.mock.calls[0]?.slice(1)).toEqual(['hold', 'v1']);
  expect(reload).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
});

it('asks before a cancel and lets the owner keep the request', async () => {
  const user = userEvent.setup();
  const act = vi.fn();
  render(<RequestControls initial={notStarted} act={act} />);
  await user.click(screen.getByRole('button', { name: 'Cancel request' }));
  const confirm = screen.getByRole('group', { name: 'Confirm cancel request' });
  expect(confirm.textContent).toContain('cannot be started again');
  expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: 'Keep it' }));
  await user.keyboard('{Enter}');
  expect(screen.queryByRole('group', { name: 'Confirm cancel request' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel request' }));
  expect(act).not.toHaveBeenCalled();
});

it('offers the preview before a release and shows a refusal', async () => {
  const user = userEvent.setup();
  const review: Controls = { ...notStarted, start: no('It has started already.'), cancel: no('The work is built; ask the delivery team.'),
    release: { offered: true }, preview: 'https://preview.example/RQ-125' };
  const act = vi.fn(async () => ({ error: pageError(new SiteError('INVALID', 'It is on hold. Resume it first.', undefined, 'not_offered')) }));
  render(<RequestControls initial={review} act={act} />);
  expect(screen.getByRole('link', { name: 'Try the preview' }).getAttribute('href')).toBe(review.preview);
  await user.click(screen.getByRole('button', { name: 'Release' }));
  const confirm = screen.getByRole('group', { name: 'Confirm release' });
  expect(within(confirm).getByRole('link', { name: 'the preview' }).getAttribute('href')).toBe(review.preview);
  await user.click(within(confirm).getByRole('button', { name: 'Release' }));
  expect(act).toHaveBeenCalledWith(expect.any(String), 'release', 'v1');
  expect((await screen.findByRole('alert')).textContent).toBe('It is on hold. Resume it first.');
});

describe.each(sources)('%s request page', data => {
  it.each(['owner', 'requester', 'viewer'] as const)('shows the controls to the product owner only (%s)', async role => {
    const { ids } = useSource(data, role);
    render(await requestView({ id: ids.waiting, place: ids.product }));
    const group = screen.queryByRole('region', { name: 'Controls' });
    if (role !== 'owner') return expect(group).toBeNull();
    expect(within(group!).getByRole('button', { name: 'Put on hold' })).toBeTruthy();
    expect(group!.textContent).toContain('The analysis is still running.');
  });
});
