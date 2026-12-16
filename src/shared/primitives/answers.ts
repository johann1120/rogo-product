import { SiteError } from './errors';

export type Answer = { questionId: string } & (
  | { choiceId: string; text?: never }
  | { text: string; choiceId?: never }
);

type Question = { id: string; choices: { id: string; label: string }[] };

export function isId(value: unknown, limit = 200): value is string {
  return typeof value === 'string' && value.length <= limit && !!value.trim();
}

export function validateAnswers(input: unknown, max: number): asserts input is Answer[] {
  if (!Array.isArray(input) || !input.length || input.length > max) throw new SiteError('INVALID');
  const ids = new Set<string>();
  for (const answer of input) {
    if (!isId(answer?.questionId) || ids.has(answer.questionId)
      || (answer.choiceId === undefined ? !isId(answer.text, 4000) : !isId(answer.choiceId) || answer.text !== undefined)) {
      throw new SiteError('INVALID');
    }
    ids.add(answer.questionId);
  }
}

export function answerLabels(questions: Question[], answers: Answer[]) {
  const given = new Map(answers.map(answer => [answer.questionId, answer]));
  if (given.size !== questions.length || given.size !== answers.length) throw new SiteError('INVALID');
  return questions.map(({ id, choices }) => {
    const answer = given.get(id);
    if (!answer) throw new SiteError('INVALID');
    if (answer.text !== undefined) return answer.text.trim();
    const choice = choices.find(item => item.id === answer.choiceId);
    if (!choice) throw new SiteError('INVALID');
    return choice.label;
  });
}
