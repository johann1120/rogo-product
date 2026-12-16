import type { Answer } from '../primitives/answers';

import './question-fields.css';

type Prompt = {
  id: string;
  text: string;
  why?: string;
  choices: { id: string; label: string; detail?: string }[];
};

export function readAnswers(questions: Prompt[], form: HTMLFormElement): Answer[] {
  const data = new FormData(form);
  return questions.map(({ id: questionId, choices }) => {
    const value = String(data.get(questionId) ?? '').trim();
    return choices.length ? { questionId, choiceId: value } : { questionId, text: value };
  });
}

export function QuestionFields({ questions, disabled }: { questions: Prompt[]; disabled: boolean }) {
  return questions.map(question => <fieldset key={question.id} disabled={disabled}>
    <legend>{question.text}</legend>
    {question.why && <p>{question.why}</p>}
    {question.choices.length ? question.choices.map(choice => <label key={choice.id}>
      <input type="radio" name={question.id} value={choice.id} required />
      <span>{choice.label}{choice.detail && <small>{choice.detail}</small>}</span>
    </label>) : <textarea aria-label={question.text} name={question.id} rows={2} required maxLength={4000} />}
  </fieldset>);
}
