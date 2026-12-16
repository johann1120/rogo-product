import type { SiteApi, SiteRequestQuestions } from '@/shared/core-api';
import type { Batch, Intake } from '../../core/ports/intake';

type Place = { productId: string; projectId: string | null; can: { canAnswerQuestions: boolean } };

function batch({ version, questions }: SiteRequestQuestions): Batch | null {
  if (!questions.length) return null;
  return {
    version,
    questions: questions.map(({ id, source, text, why, choices }) => ({
      id, source, text, ...(why !== null && { why }),
      choices: choices.map(({ id, label, detail }) => ({ id, label, ...(detail !== null && { detail }) })),
    })),
  };
}

export function apiIntake(call: SiteApi['call'], { productId, projectId, can }: Place): Intake {
  const request = (id: string) => ({ params: { productId, id }, query: { project: projectId ?? undefined } });
  return {
    async read(id) {
      if (!can.canAnswerQuestions) return null;
      return batch((await call('questions', request(id))).data);
    },
    async answer(id, { operationId, version, answers }) {
      await call('answerQuestions', { ...request(id), body: { opId: operationId, version, answers } });
    },
  };
}
