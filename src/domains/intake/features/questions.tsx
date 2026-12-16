'use client';

import { useRef, useState, type SubmitEvent } from 'react';
import { QuestionFields, readAnswers } from '@/shared/ui/question-fields';
import { pageError, type Result } from '@/shared/primitives/errors';
import type { Batch, Submission } from '../core/ports/intake';
import './questions.css';

type Props = {
  batch: Batch;
  answerAction: (submission: Submission) => Promise<Result<void>>;
};

export function Questions(props: Props) {
  return <AnswerForm key={props.batch.version} {...props} />;
}

function AnswerForm({ batch, answerAction }: Props) {
  const operation = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const answers = readAnswers(batch.questions, event.currentTarget);
    setPending(true);
    setError('');
    try {
      operation.current ??= crypto.randomUUID();
      const result = await answerAction({ operationId: operation.current, version: batch.version, answers });
      if (result.error) setError(result.error.message);
      else setSent(true);
    } catch (cause) {
      setError(pageError(cause).message);
    } finally {
      setPending(false);
    }
  }

  if (sent) return <p role="status">Answers sent.</p>;
  return <form className="intake-questions question-fields" id="questions" aria-label="Questions for you" tabIndex={-1}
    onSubmit={submit} onChange={() => { operation.current = null; setError(''); }}>
    <QuestionFields questions={batch.questions} disabled={pending} />
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={pending}>{pending ? 'Sending…' : 'Send answers'}</button>
  </form>;
}
