import { expect, it, vi } from 'vitest';
import { createIntakeState, sampleIntake } from '@/domains/intake/infrastructure/sample';
import { operations } from '@/shared/primitives/operations';
import { answers } from './contracts/intake';
import { request } from './sample-fixture';
import { answer } from '@/app/answers';

vi.mock('@/app/resolve', () => ({ resolvePlace: vi.fn(() => { throw new Error('Unexpected lookup'); }) }));

function setup() {
  const state = createIntakeState();
  const receipts = new Map();
  const changed = vi.fn();
  function adapter(person: string, can = true, visible = true) {
    return sampleIntake(state, can, id => visible && id === request, operations(receipts, person, 'visuals'), changed);
  }
  return {
    requester: adapter('p2'), owner: adapter('p1'), viewer: adapter('p3', false),
    elsewhere: adapter('p2', true, false), changed,
  };
}

it('refuses a fresh submission of the same answers after the sample batch closes', async () => {
  const { owner, requester } = setup();
  const batch = (await owner.read(request))!;
  await owner.answer(request, answers(batch));
  for (const intake of [owner, requester]) {
    await expect(intake.answer(request, answers(batch))).rejects.toMatchObject({ code: 'INVALID' });
  }
});

it('clears the shared wait and sends one notification across a retry', async () => {
  const { requester, owner, changed } = setup();
  const batch = (await requester.read(request))!;
  const input = answers(batch);
  expect(owner.waiting(request)).toBe(batch.questions[0]!.text);
  await requester.answer(request, input);
  await requester.answer(request, input);
  expect(owner.waiting(request)).toBeUndefined();
  expect(requester.waiting(request)).toBeUndefined();
  expect(changed).toHaveBeenCalledExactlyOnceWith(request);
});

it('validates server action inputs before looking up a place', async () => {
  const input = answers((await setup().requester.read(request))!);
  for (const invalid of [null, {}, { ...input, operationId: '' }, { ...input, answers: [null] },
    { ...input, answers: [{ questionId: 'names', text: ' ', choiceId: 'both' }] },
    { ...input, answers: [{ questionId: 'names', text: ' ' }] },
    { ...input, answers: [{ questionId: 'names', text: 'x'.repeat(4001) }] },
    { ...input, answers: [{ choiceId: 1, questionId: 'names' }] }, { ...input, version: -1 }]) {
    expect(await answer('visuals', request, invalid as typeof input)).toMatchObject({ error: { code: 'INVALID' } });
  }
  expect(await answer('', request, input)).toMatchObject({ error: { code: 'INVALID' } });
  expect(await answer('visuals', ' ', input)).toMatchObject({ error: { code: 'INVALID' } });
});
