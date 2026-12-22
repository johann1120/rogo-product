import type { SiteApi, SiteIntakeReview, SiteRequestQuestions } from '@/shared/core-api';
import type { Batch, Intake, Review } from '../../core/ports/intake';

type Place = { productId: string; can: { canAnswerQuestions: boolean } };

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

function review({ member, stage, intake, version, verdict, changeRequests, ...rest }: SiteIntakeReview): Review {
  return {
    ...rest,
    member: { id: member.id, title: member.title, ...(member.number !== null && { number: member.number }) },
    steps: stage.steps, current: stage.current, state: intake.state,
    ...(version && { version: { number: version.number, submitted: version.state === 'submitted' } }),
    ...(verdict && { verdict }),
    changeRequests: changeRequests.map(({ project, title, requirements, ...cr }) => ({
      ...cr, ...(project !== null && { project }), ...(title !== null && { title }),
      requirements: requirements.map(({ acceptanceCriteria, ...requirement }) => ({
        ...requirement, criteria: acceptanceCriteria.map(({ id, criterion }) => ({ id, text: criterion })),
      })),
    })),
  };
}

export function apiIntake(call: SiteApi['call'], { productId, can }: Place): Intake {
  const request = (id: string) => ({ params: { productId, id }, query: {} });
  return {
    async read(id) {
      if (!can.canAnswerQuestions) return null;
      return batch((await call('questions', request(id))).data);
    },
    async review(id) {
      return (await call('intakeReview', request(id))).data.reviews.map(review);
    },
    async answer(id, { operationId, version, answers }) {
      await call('answerQuestions', { ...request(id), body: { opId: operationId, version, answers } });
    },
  };
}
