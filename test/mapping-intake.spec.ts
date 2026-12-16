import { expect, it, vi } from 'vitest';
import { apiIntake } from '@/domains/intake/infrastructure/api/intake';
import { createSiteApi, siteRequestQuestionSchema } from '@/shared/core-api';

const place = { productId: 'p', projectId: 's', can: { canAnswerQuestions: true } };
const version = 'batch-1';
const answer = {
  operationId: 'first-attempt', version,
  answers: [{ questionId: 'which', choiceId: 'fees' }, { questionId: 'where', text: 'On a phone' }],
};

it('skips reading without the switch, and leaves authorization of a submitted batch with Core', async () => {
  const fetch = vi.fn(async () => Response.json({ data: { version, questions: [] } }));
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch });
  const intake = apiIntake(call, { ...place, can: { canAnswerQuestions: false } });
  expect(await intake.read('r')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  await intake.answer('r', answer);
  expect(fetch).toHaveBeenCalledOnce();
  expect(await apiIntake(call, place).read('r')).toBeNull();
});

it('maps both question sources and choice details, and submits one versioned batch to the same place', async () => {
  expect(siteRequestQuestionSchema.shape.source.options).toEqual(['intake', 'delivery']);
  const questions = [
    { id: 'which', source: 'intake', text: 'Which amount?', why: 'To size the card.',
      choices: [{ id: 'fees', label: 'Fees', detail: 'The total' }, { id: 'rate', label: 'Rate' }] },
    { id: 'where', source: 'delivery', text: 'Where?', choices: [] },
  ];
  const data = { version, questions: questions.map(item => ({
    ...item, why: item.why ?? null, askedAt: 'today',
    choices: item.choices.map(choice => ({ ...choice, detail: choice.detail ?? null })),
  })) };
  const calls: unknown[] = [];
  const { call } = createSiteApi({ baseUrl: 'https://core.test', headers: () => ({}), fetch: async (url, init) => {
    calls.push([init?.method, String(url), init?.body && JSON.parse(String(init.body))]);
    return Response.json({ data });
  } });
  const intake = apiIntake(call, place);
  expect(await intake.read('r')).toStrictEqual({ version, questions });
  await intake.answer('r', answer);
  await apiIntake(call, { ...place, projectId: null }).read('r');
  const path = 'https://core.test/site/v1/products/p/requests/r/questions';
  expect(calls).toEqual([
    ['GET', path + '?project=s', undefined],
    ['POST', path + '/answers?project=s', { opId: answer.operationId, version, answers: answer.answers }],
    ['GET', path, undefined],
  ]);
});
