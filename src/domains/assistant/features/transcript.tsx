import { ScreenComparison } from './screen-comparison';
import { QuestionFields, readAnswers } from '@/shared/ui/question-fields';
import { proposalsOf } from '../core/services/proposals';
import { openQuestion } from '../core/services/conversation';
import type { Proposal, Reply, Turn } from '../core/ports/assistant';

export type Respond = (command: 'send' | 'answer' | 'accept' | 'dismiss' | 'undo' | 'close', value: string | Reply) => void;
type Controls = { respond: Respond; ended: boolean; busy: boolean };

function Card({ proposal, respond, busy, ended }: Controls & { proposal: Proposal }) {
  if (proposal.status === 'dismissed') return null;
  return <section className="proposal" aria-label={proposal.summary}>
    <strong>{proposal.summary}</strong>
    {proposal.reason && <p>{proposal.reason}</p>}
    {proposal.parts?.length ? <ul aria-label="Request parts">
      {proposal.parts.map(({ title, waitsFor }, index) => <li key={index}>
        <b>{title}</b>
        {waitsFor.length > 0 && <p>Waits for {waitsFor.join(', ')}</p>}
      </li>)}
    </ul> : null}
    {proposal.before && <p><b>Before</b> {proposal.before}</p>}
    {proposal.after && <p><b>After</b> {proposal.after}</p>}
    {proposal.status === 'failed' && <p>Couldn’t apply this change.</p>}
    {proposal.status === 'expired' && <p>This proposal has expired.</p>}
    {proposal.status === 'pending' && !ended && <div className="chat-actions">
      <button className="primary" disabled={busy} onClick={() => respond('accept', proposal.id)}>Accept</button>
      <button className="text-action" disabled={busy} onClick={() => respond('dismiss', proposal.id)}>Dismiss</button>
    </div>}
    {proposal.status === 'accepted' && <div className="chat-actions">Accepted
      {!ended && proposal.canUndo && <button className="text-action" disabled={busy}
        onClick={() => respond('undo', proposal.id)}>Undo</button>}
    </div>}
    {proposal.status === 'undone' && <p>Undone</p>}
  </section>;
}

export function Transcript({ events, base, ...controls }: Controls & { events: Turn[]; base: string }) {
  const active = openQuestion(events);
  const proposals = proposalsOf(events);
  const questions = new Map(events.flatMap(turn => turn.question ? [[turn.question.id, turn.question] as const] : []));
  const shown = new Set<string>();
  return events.map(({ sequence, message, question, answered, comparison, images, proposal }) => {
    const current = proposal && !shown.has(proposal.id) && proposals.get(proposal.id);
    if (proposal) shown.add(proposal.id);
    return <div key={sequence}>
      {message && <p className="speech" data-author={message.author}><strong>{message.author}</strong>{message.text}</p>}
      {question && (!controls.ended && question === active
        ? <form className="agent-question question-fields" onSubmit={event => {
            event.preventDefault();
            controls.respond('answer', { questionId: question.id, answers: readAnswers(question.questions, event.currentTarget) });
          }}>
            <QuestionFields questions={question.questions} disabled={controls.busy} />
            <button className="primary" disabled={controls.busy}>Send answers</button>
          </form>
        : question.questions.map(item => <p key={item.id}>{item.text}</p>))}
      {answered && <p className="speech" data-author="You"><strong>You</strong>
        {answered.answers.map(answer => {
          const prompt = questions.get(answered.id)?.questions.find(item => item.id === answer.questionId);
          const choice = prompt?.choices.find(item => item.id === answer.choiceId);
          return answer.text ?? choice?.label ?? 'Answer sent';
        }).join('\n')}
      </p>}
      {comparison && <ScreenComparison view={comparison} />}
      {images && <div className="comparison">{images.map(({ fileId, label }) => <figure key={fileId}>
        <img src={base + encodeURIComponent(fileId)} width="240" height="172" alt={label} />
        <figcaption>{label}</figcaption>
      </figure>)}</div>}
      {current && <Card {...controls} proposal={current} />}
    </div>;
  });
}
