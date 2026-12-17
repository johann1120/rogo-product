import { sources, useSource } from './source';
import { RouteStream } from './route-stream';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ReactNode } from 'react';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import Layout from '@/app/[place]/layout';
import WorkPage from '@/app/[place]/work/page';
import { requestView } from '@/app/request-view';
import { NewRequest } from '@/domains/work-items/features/create/new-request';
import { create, similar } from '@/app/work-actions';

const navigation = vi.hoisted(() => ({ path: '/' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => navigation.path,
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetSample();
});

describe.each(sources)('%s roles', data => {
  function setup(role: 'viewer' | 'owner' | 'requester') {
    const { ids } = useSource(data, role);
    vi.stubGlobal('EventSource', RouteStream);
    const place = ids.product;
    const params = Promise.resolve({ place });
    const frame = (children: ReactNode) => Layout({ params, children });
    return { place, params, frame, waiting: ids.waiting };
  }

  it('Viewer reads the list and a request with no way to create, converse or manage areas', async () => {
    const { place, params, frame, waiting } = setup('viewer');
    const view = render(await frame(await WorkPage({ params })));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Add Spanish/ }).getAttribute('href')).toBe('/' + place + '/work/' + waiting);
    for (const text of ['New request', 'Ask the agent', 'Ask about an area', 'Manage areas']) expect(screen.queryByText(text)).toBeNull();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Add area/ })).toBeNull();
    view.rerender(await frame(await requestView({ id: waiting, place })));
    expect(screen.getByRole('list', { name: 'Workflow' })).toBeTruthy();
    for (const text of ['Ask about this request', 'Add note', 'Add file', 'Send answers']) expect(screen.queryByText(text)).toBeNull();
  });

  async function journey(profile: 'owner' | 'requester') {
    const { place, params, frame, waiting } = setup(profile);
    const source = await resolvePlace(place);
    const user = userEvent.setup();
    const count = (await source.work.list()).rows.length;
    const open = vi.fn();
    const view = render(<NewRequest place={place} areas={source.areas}
      open={open} createAction={create.bind(null, place)} similarAction={similar.bind(null, place)} />);
    await user.type(screen.getByLabelText('Title'), 'Travel savings');
    await user.type(screen.getByLabelText(/What would/), 'Display the annual interest');
    await user.click(screen.getByText('Send request'));
    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    const id = open.mock.calls[0]![0].split('/').at(-1);
    view.rerender(await requestView({ place, id }));
    await user.type(screen.getByLabelText('New note'), 'Also on mobile');
    await user.click(screen.getByText('Add note'));
    expect(await screen.findByText(/Also on mobile/)).toBeTruthy();
    expect((await source.work.request(id)).notes[0]?.text).toBe('Also on mobile');

    view.rerender(await requestView({ place, id: waiting }));
    await user.click(screen.getByLabelText('Labels only'));
    await user.click(screen.getByLabelText('Show the English text'));
    await user.click(screen.getByText('Send answers'));
    expect(await screen.findByText('Answers sent.')).toBeTruthy();
    expect((await source.work.request(waiting)).status.waitingOn).toBeNull();

    navigation.path = '/' + place + '/work/' + id;
    view.rerender(await frame(await requestView({ place, id })));
    expect(await screen.findByText(/The agent sees Request Travel savings/)).toBeTruthy();
    const box = await screen.findByLabelText<HTMLTextAreaElement>('Message');
    await waitFor(() => expect(box.disabled).toBe(false));
    await user.type(box, 'Show the rate');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(await screen.findByLabelText('Just the rate'));
    await user.type(screen.getByLabelText('Where do you see the problem?'), 'On my phone');
    await user.click(screen.getByText('Send answers'));
    const idea = within(await screen.findByRole('region', { name: 'Preview cards at phone width' }));
    await user.click(idea.getByText('Accept'));
    await user.click(await idea.findByText('Undo'));
    expect(await idea.findByText('Undone')).toBeTruthy();
    expect((await source.work.list()).rows).toHaveLength(count + 1);
    view.unmount();
    return { user, params, place, frame };
  }

  it('Requester creates work, adds a note, answers and accepts and undoes a proposal', async () => {
    await journey('requester');
  });

  it('Product owner completes the same journey and adds an area', async () => {
    const { user, frame, place } = await journey('owner');
    render(await frame(await WorkPage({ params: Promise.resolve({ place }) })));
    await user.click(screen.getByRole('button', { name: 'Add area under Cards' }));
    await user.type(screen.getByLabelText('Area name'), 'Travel');
    await user.click(screen.getByRole('button', { name: 'Add area' }));
    expect(await screen.findByText('Area added.')).toBeTruthy();
    expect((await resolvePlace(place)).areas.some(area => area.name === 'Travel')).toBe(true);
  });
});
