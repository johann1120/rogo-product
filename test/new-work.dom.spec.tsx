import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resetSample } from '@/app/sample-state';
import { resolvePlace } from '@/app/resolve';
import { create, similar } from '@/app/work-actions';
import { NewRequest } from '@/domains/work-items/features/create/new-request';
import { Updates } from '@/domains/work-items/features/request/updates';
import { renderRequest } from './request-fixture';
import { renderList } from './list-fixture';
import type { Result } from '@/shared/primitives/errors';
import type { Summary } from '@/domains/work-items/core/ports/work';

beforeEach(resetSample);

async function setup(match = similar.bind(null, 'visuals'), send = create.bind(null, 'visuals'), key = 'visuals') {
  const { areas, place } = await resolvePlace(key);
  const open = vi.fn();
  const view = render(<NewRequest areas={areas} place={key} projects={place.projects}
    similarAction={match} createAction={send} open={open} />);
  return { open, view, user: userEvent.setup() };
}

it.each(['Request', 'Bug', 'Idea'])('creates a %s and opens its page and list row', async kind => {
  const { open, view, user } = await setup();
  await user.click(screen.getByText(kind));
  await user.selectOptions(screen.getByLabelText('Project'), 'studio');
  const title = kind + ' for statements';
  await user.type(screen.getByLabelText('Title'), title);
  await user.type(screen.getAllByRole('textbox')[1]!, 'Show the full rate');
  if (kind === 'Bug') await user.type(screen.getByLabelText('Expected result'), 'Four decimals');
  if (kind === 'Idea') expect(screen.queryByText(/Areas/)).toBeNull();
  else {
    await user.click(screen.getByText(/Areas/));
    await user.click(screen.getByLabelText(/Product views \/ Cards/));
  }
  await user.click(screen.getByText(kind === 'Idea' ? 'Save idea' : 'Send request'));
  await waitFor(() => expect(open).toHaveBeenCalledOnce());
  const id = open.mock.calls[0]![0].split('/').at(-1);
  view.unmount();
  const page = await renderRequest(id);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
  if (kind === 'Bug') expect(screen.getByText(/Four decimals/)).toBeTruthy();
  page.unmount();
  await renderList();
  await user.click(screen.getByText('Not started'));
  expect(screen.getByRole('link', { name: title })).toBeTruthy();
});

it('keeps the draft on failure and retries with one id at a single project', async () => {
  const send = vi.fn<typeof create>().mockRejectedValue(new Error('private'));
  const { user } = await setup(undefined, send.bind(null, 'visuals'), 'visuals~studio');
  expect(screen.queryByLabelText('Project')).toBeNull();
  await user.type(screen.getByLabelText('Title'), 'Fees');
  await user.type(screen.getAllByRole('textbox')[1]!, 'Show fees');
  await user.click(screen.getByText('Send request'));
  expect((await screen.findByRole('alert')).textContent).not.toContain('private');
  await user.click(screen.getByText('Send request'));
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
  expect(send.mock.calls[1]?.[2].projectId).toBe('studio');
});

it('does not offer a form without projects', async () => {
  await setup(undefined, undefined, 'research');
  expect(screen.getByText(/No projects/)).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('shows current matches and discards a late reply while keeping a limited draft', async () => {
  const late = Promise.withResolvers<Result<Summary[]>>();
  const match = vi.fn<typeof similar>().mockImplementationOnce(() => late.promise)
    .mockImplementationOnce(similar).mockResolvedValueOnce({ error: { code: 'LIMIT_REACHED', message: 'Daily limit', retryAt: 'tomorrow' } });
  await setup(match.bind(null, 'visuals'), undefined, 'visuals~studio');
  const input = screen.getByLabelText('Title');
  fireEvent.change(input, { target: { value: 'fee' } });
  await waitFor(() => expect(match).toHaveBeenCalledOnce());
  fireEvent.change(input, { target: { value: 'Interest rate' } });
  expect((await screen.findAllByRole('link', { name: /Interest rate is cut/ })).length).toBe(1);
  await act(async () => late.resolve({ value: [] }));
  expect(screen.queryByText(/No similar/)).toBeNull();
  fireEvent.change(input, { target: { value: 'Interest rate please' } });
  expect(await screen.findByText(/Daily limit.*tomorrow/)).toBeTruthy();
  expect(screen.getByDisplayValue('Interest rate please')).toBeTruthy();
});

it('adds a note and a file in place with independent controls', async () => {
  const user = userEvent.setup();
  const props = { id: 'RQ-128', place: 'visuals', notes: [], files: [] };
  const { writes } = await resolvePlace();
  const view = render(<Updates {...props} noteAction={async (op, body) => ({ value: await writes.note(op, props.id, body) })} />);
  expect(screen.queryByText('Add file')).toBeNull();
  await user.type(screen.getByLabelText('New note'), 'Look here');
  await user.click(screen.getByText('Add note'));
  expect(await screen.findByText(/Look here/)).toBeTruthy();
  view.rerender(<Updates {...props} attachAction={async (op, file) => ({
    value: await writes.attach(op, props.id, { name: file.name, contentType: file.type, data: new Uint8Array([65]) }),
  })} />);
  expect(screen.queryByText('Add note')).toBeNull();
  await user.upload(screen.getByLabelText(/PNG/), new File(['a'], 'amount.txt', { type: 'text/plain' }));
  await user.click(screen.getByText('Add file'));
  expect(await screen.findByRole('link', { name: 'amount.txt' })).toBeTruthy();
});

it('refuses oversized and unsupported files before uploading', async () => {
  const send = vi.fn();
  render(<Updates id="id" place="visuals" files={[]} notes={[]} attachAction={send} />);
  const input = screen.getByLabelText(/PNG/);
  for (const file of [new File(['html'], 'a.html', { type: 'text/html' }),
    new File([new Uint8Array(2100000)], 'large.pdf', { type: 'application/pdf' })]) {
    fireEvent.change(input, { target: { files: [file] } });
    await userEvent.click(screen.getByText('Add file'));
    expect(screen.getByRole('alert').textContent).toContain('2 MB');
    expect(send).not.toHaveBeenCalled();
  }
});
