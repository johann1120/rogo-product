import { afterEach, expect, it, vi } from 'vitest';
import { history, openThread, respond } from '@/app/assistant-actions';
import { GET } from '@/app/[place]/conversations/[id]/[image]/route';
import { resetSample } from '@/app/sample-state';

afterEach(() => { vi.unstubAllEnvs(); resetSample(); });

it('validates the commands and only serves private images to the participant', async () => {
  const key = 'visuals';
  const id = (await openThread(key, 'one', { kind: 'product', id: key })).value!.id;
  expect((await history(key, id, -1)).error?.code).toBe('INVALID');
  expect((await respond(key, 'op', id, 'send', ' ')).error?.code).toBe('INVALID');
  expect((await openThread(key, 'op', { kind: 'area', id: ' ' })).error?.code).toBe('INVALID');
  await respond(key, 'send', id, 'send', 'Make it fit');
  await history(key, id, 0);
  const question = (await history(key, id, 0)).value!.events.at(-1)!.question!;
  expect((await respond(key, 'missing', id, 'answer', { questionId: question.id, answers: [] })).error?.code).toBe('INVALID');
  expect((await respond(key, 'invalid', id, 'answer', 'Just the rate')).error?.code).toBe('INVALID');
  await respond(key, 'choice', id, 'answer', {
    questionId: question.id,
    answers: question.questions.map(item => item.choices.length ? { questionId: item.id, choiceId: item.choices[0]!.id }
      : { questionId: item.id, text: 'On my phone' }),
  });
  await history(key, id, 0);
  const get = () => GET(new Request('http://localhost'), { params: Promise.resolve({ id, place: key, image: 'after' }) });
  const image = await get();
  expect(image.status).toBe(200);
  expect(image.headers.get('cache-control')).toContain('no-store');
  expect(await image.text()).toContain('4.25%');
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', 'owner');
  expect((await get()).status).toBe(404);
});
