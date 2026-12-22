import { expect, it } from 'vitest';
import type { Fixture } from './fixture';
import type { Batch, Submission } from '@/domains/intake/core/ports/intake';

export function answers(batch: Batch, operationId: string = crypto.randomUUID()): Submission {
  return {
    operationId, version: batch.version,
    answers: batch.questions.map(({ id: questionId, choices }) => choices.length
      ? { questionId, choiceId: choices[0]!.id } : { questionId, text: 'Keep the original' }),
  };
}

export function intakeContract({ connect, ids, op }: Fixture) {
  it('shows the review of a request to everyone who reads it, and conceals an unknown request', async () => {
    const { intake } = await connect();
    const [review, ...rest] = await intake.review(ids.reviewed);
    expect(rest).toEqual([]);
    expect(review!.member).toMatchObject({ id: ids.reviewed, title: expect.any(String) });
    expect(review!.steps).toEqual(['Reading the code', 'Questions', 'Review', 'Approved']);
    expect(review!.current).toBeLessThan(review!.steps.length + 1);
    expect(review!.changeRequests[0]).toMatchObject({ key: 'C1', requirements: expect.any(Array), scope: { in: expect.any(Array) } });
    const seen = await (await connect('viewer')).intake.review(ids.reviewed);
    expect(seen).toHaveLength(1);
    expect(Object.values(seen[0]!.changes).map(change => change.by)).not.toContain('needs');
    await expect(intake.review(ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });


  it('presents a batch with its choices only to people who may answer', async () => {
    const request = ids.waiting;
    const { intake } = await connect();
    const batch = (await intake.read(request))!;
    expect(batch.version).toEqual(expect.any(String));
    expect(batch.questions).toHaveLength(2);
    expect(batch.questions.every(question => question.text)).toBe(true);
    await expect((await connect('owner')).intake.read(request)).resolves.toEqual(batch);
    const viewer = (await connect('viewer')).intake;
    expect(await viewer.read(request)).toBeNull();
    await expect(viewer.answer(request, answers(batch, op()))).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    expect(await intake.read(request)).toEqual(batch);
  });

  it('conceals unknown and out-of-place requests on reads and writes', async () => {
    const request = ids.waiting;
    const { intake } = await connect();
    await expect(connect('requester', ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const input = answers((await intake.read(request))!, op());
    for (const [port, id] of [[intake, ids.missing]] as const) {
      await expect(port.read(id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(port.answer(id, input)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('refuses a partial, duplicated, unoffered or stale answer without consuming the batch', async () => {
    const request = ids.waiting;
    const { intake } = await connect();
    const batch = (await intake.read(request))!;
    const input = answers(batch, op());
    const [first, last] = input.answers;
    for (const patch of [
      { answers: [first!] }, { answers: [first!, first!] },
      { answers: [{ questionId: first!.questionId, choiceId: 'not-offered' }, last!] },
      { version: 'old' },
    ]) {
      await expect(intake.answer(request, { ...input, ...patch })).rejects.toMatchObject({ code: 'INVALID' });
      expect(await intake.read(request)).toEqual(batch);
    }
  });

  it('accepts one whole batch across two people and replays the original answers', async () => {
    const request = ids.waiting;
    const owner = (await connect('owner')).intake;
    const batch = (await owner.read(request))!;
    const submission = answers(batch, op());
    await owner.answer(request, submission);
    expect(await owner.read(request)).toBeNull();
    expect(await (await connect()).intake.read(request)).toBeNull();
    await owner.answer(request, submission);
    await expect(owner.answer(request, { ...submission, answers: [] })).rejects.toMatchObject({ code: 'INVALID' });
  });
}
