import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Live } from '@/app/live';
import { listSource, resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { WorkList } from '@/domains/work-items/features/list/work-list';
import { defaults } from '@/domains/work-items/core/ports/settings';
import type { EventPage } from '@/platform/events/port';
import type { Transport } from '@/platform/events/feed';
import { request, draft } from './sample-fixture';
import { answers } from './contracts/intake';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => {
  resetSample();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  refresh.mockReset();
});

function channel() {
  let deliver: (page: EventPage) => void;
  let disconnect: () => void;
  const close = vi.fn();
  const poll = vi.fn<Transport['poll']>();
  const stream = vi.fn<NonNullable<Transport['stream']>>((_, receive, offline) => {
    deliver = receive;
    disconnect = offline;
    return close;
  });
  return { stream, poll, close, send: (page: EventPage) => deliver(page), offline: () => disconnect() };
}

it('ignores duplicates, recovers from a gap and reconnect, resets on switch and cleans up', async () => {
  vi.useFakeTimers();
  const transport = channel();
  const site = (place: string) => <Live place={place} canTalk={false} initial="0" transport={transport}>Work</Live>;
  const view = render(site('visuals'));
  const first: EventPage = { cursor: 'a:+/2=', reread: false, events: [{ type: 'request.changed', id: request }] };
  transport.send(first);
  transport.send(first);
  expect(refresh).toHaveBeenCalledTimes(1);
  transport.send({ ...first, cursor: 'A+/1=' });
  expect(refresh).toHaveBeenCalledTimes(2);
  transport.send({ cursor: 'A+/1=', events: [], reread: true });
  expect(refresh).toHaveBeenCalledTimes(3);
  transport.poll.mockResolvedValue({ cursor: 'A+/1=', reread: false, events: [] });
  transport.offline();
  await vi.advanceTimersByTimeAsync(2500);
  expect(transport.poll).toHaveBeenCalledWith('/visuals/events?after=A%2B%2F1%3D', expect.anything());
  expect(refresh).toHaveBeenCalledTimes(4);
  const late = transport.stream.mock.calls.at(-1)![1];
  view.rerender(site('catalog'));
  expect(transport.stream.mock.calls.at(-1)![0]).toBe('/catalog/events?after=0');
  late({ ...first, cursor: '99' });
  expect(refresh).toHaveBeenCalledTimes(4);
  view.unmount();
  expect(transport.close).toHaveBeenCalledTimes(2);
});

it.each(['poll', 'stream'])('re-reads work created in another view over %s', async mode => {
  const session = await resolvePlace();
  const input = channel();
  const transport = mode === 'stream' ? input : { poll: input.poll };
  const page = async () => <Live place="visuals" initial="0" canTalk={false} transport={transport}>
    <WorkList {...await listSource()} initial={defaults} saveAction={async () => {}} olderAction={vi.fn()} />
  </Live>;
  const deferred = Promise.withResolvers<EventPage>();
  input.poll.mockReturnValue(deferred.promise);
  const view = render(await page());
  await userEvent.click(screen.getByText('Not started'));
  refresh.mockImplementation(async () => view.rerender(await page()));
  await (await resolvePlace('visuals~studio')).writes.create('op', draft);
  await act(async () => {
    const result = await session.events.after('0');
    if (mode === 'stream') input.send(result);
    else deferred.resolve(result);
  });
  expect(await screen.findByRole('link', { name: draft.title })).toBeTruthy();
});

it('keeps the open preview on its id as an answer changes progress', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const transport = channel();
  const page = async () => <Live place="visuals" initial="0" canTalk={false} transport={transport}>
    <WorkList {...await listSource()} initial={defaults} saveAction={async () => {}} olderAction={vi.fn()} />
  </Live>;
  const view = render(await page());
  refresh.mockImplementation(async () => view.rerender(await page()));
  await userEvent.click(within(screen.getByRole('table')).getByRole('link', { name: /Add Spanish/ }));
  const preview = within(screen.getByRole('complementary', { name: 'Request preview' }));
  expect(preview.getByText('Needs you')).toBeTruthy();
  const { intake, events } = await resolvePlace();
  await intake.answer(request, answers((await intake.read(request))!));
  await act(async () => transport.send(await events.after('0')));
  expect(preview.getByText('Intake')).toBeTruthy();
  expect(screen.queryByText('One request needs your answer')).toBeNull();
});
