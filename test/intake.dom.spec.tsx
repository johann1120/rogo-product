import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Submission } from '@/domains/intake/core/ports/intake';
import { Questions } from '@/domains/intake/features/questions';
import { createIntakeState, sampleIntake } from '@/domains/intake/infrastructure/sample';
import { operations } from '@/shared/primitives/operations';
import { attempt } from '@/shared/primitives/errors';
import { request } from './sample-fixture';

async function fixture() {
  const state = createIntakeState();
  const intake = sampleIntake(state, true, () => true, operations(new Map(), 'p2', 'visuals'), vi.fn());
  const batch = (await intake.read(request))!;
  const answerAction = vi.fn((data: Submission) => attempt(() => intake.answer(request, data)));
  return { batch, answerAction, intake };
}

it('requires a choice for each question and sends both answers together', async () => {
  const user = userEvent.setup();
  const { batch, answerAction, intake } = await fixture();
  render(<Questions batch={batch} answerAction={answerAction} />);
  expect(screen.getByRole('form', { name: 'Questions for you' }).id).toBe('questions');
  expect(screen.getAllByRole('group')).toHaveLength(2);
  await user.click(screen.getByLabelText('Labels only'));
  await user.click(screen.getByText('Send answers'));
  expect(answerAction).not.toHaveBeenCalled();
  await user.click(screen.getByLabelText('Show the English text'));
  await user.click(screen.getByText('Send answers'));
  expect(answerAction).toHaveBeenCalledExactlyOnceWith({
    version: batch.version, operationId: expect.any(String),
    answers: [{ questionId: 'names', choiceId: 'labels' }, { questionId: 'missing', choiceId: 'english' }],
  });
  expect((await screen.findByRole('status')).textContent).toBe('Answers sent.');
  expect(await intake.read(request)).toBeNull();
});

it('keeps the choices on a lost response and retries with the same browser id', async () => {
  const user = userEvent.setup();
  const { batch, answerAction, intake } = await fixture();
  answerAction.mockImplementationOnce(async input => {
    await intake.answer(request, input);
    throw new Error('private message');
  });
  render(<Questions batch={batch} answerAction={answerAction} />);
  await user.click(screen.getByLabelText('Labels and product names'));
  await user.click(screen.getByLabelText('Hide that detail'));
  await user.click(screen.getByText('Send answers'));
  expect((await screen.findByRole('alert')).textContent).not.toContain('private message');
  expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(2);
  await user.click(screen.getByText('Send answers'));
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(answerAction.mock.calls[1]).toEqual(answerAction.mock.calls[0]);
});

it('shows a second answer refusal instead of pretending to send it', async () => {
  const user = userEvent.setup();
  const { batch, answerAction, intake } = await fixture();
  render(<Questions batch={batch} answerAction={answerAction} />);
  await user.click(screen.getByLabelText('Labels only'));
  await user.click(screen.getByLabelText('Hide that detail'));
  await intake.answer(request, {
    operationId: 'earlier', version: batch.version,
    answers: [{ questionId: 'names', choiceId: 'both' }, { questionId: 'missing', choiceId: 'english' }],
  });
  await user.click(screen.getByText('Send answers'));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText('Answers sent.')).toBeNull();
});

it('shows the reason, choice detail and accepts a written reply in a mixed batch', async () => {
  const { batch, answerAction } = await fixture();
  const [first, second] = batch.questions;
  first!.why = 'We need a consistent label.';
  first!.choices[0]!.detail = 'Leave names unchanged.';
  second!.choices = [];
  const user = userEvent.setup();
  render(<Questions batch={batch} answerAction={answerAction} />);
  expect(screen.getByText(first!.why)).toBeTruthy();
  expect(screen.getByText('Leave names unchanged.')).toBeTruthy();
  await user.click(screen.getByText('Labels only'));
  await user.type(screen.getByRole('textbox', { name: second!.text }), 'Keep the original');
  await user.click(screen.getByText('Send answers'));
  expect(answerAction).toHaveBeenCalledWith(expect.objectContaining({
    answers: [{ questionId: 'names', choiceId: 'labels' }, { questionId: 'missing', text: 'Keep the original' }],
  }));
  expect(await screen.findByText('Answers sent.')).toBeTruthy();
});
