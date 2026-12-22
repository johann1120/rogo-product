import type { ReactNode } from 'react';
import { Label } from '@/shared/ui/indicators';
import type { Review, ReviewChange, ReviewChangeRequest, ReviewPlan } from '../../core/ports/intake';
import { changeWords, sourceWords, statusLine, stepState, verdictWords } from '../../core/services/review';
import './review.css';

type Changes = Record<string, ReviewChange>;

function Badge({ change }: { change?: ReviewChange | undefined }) {
  if (!change) return null;
  const waits = change.by === 'needs' || change.by === 'delivery';
  return <Label tone={change.by === 'needs' ? 'amber' : waits ? 'quiet' : 'green'}>{changeWords(change)}</Label>;
}

function Part({ title, change, children }: { title: string; change?: ReviewChange | undefined; children: ReactNode }) {
  return <section className="review-part" aria-label={title}>
    <header><h3>{title}</h3><Badge change={change} /></header>
    {children}
  </section>;
}

function Lines({ items }: { items: string[] }) {
  return items.length ? <ul className="review-lines">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    : <p className="muted">Nothing yet.</p>;
}

function Stage({ steps, current }: Pick<Review, 'steps' | 'current'>) {
  return <ol className="review-stage" aria-label="Stage">
    {steps.map((step, index) => {
      const state = stepState(index, current);
      return <li key={step} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>{step}</li>;
    })}
  </ol>;
}

function ChangeRequest({ cr, changes }: { cr: ReviewChangeRequest; changes: Changes }) {
  const part = (name: string) => changes[cr.key + '.' + name];
  return <article className="review-change" aria-label={cr.key + (cr.title ? ' ' + cr.title : '')}>
    <header>
      <p className="muted">{cr.key}{cr.project && <> on {cr.project}</>}</p>
      <h3>{cr.title ?? 'Not titled yet'}</h3>
      <Badge change={changes[cr.key] ?? part('title')} />
    </header>
    <Part title="Requirements" change={part('requirements')}>
      {cr.requirements.length === 0 && <p className="muted">Nothing yet.</p>}
      <ul className="review-requirements">
        {cr.requirements.map(requirement => <li key={requirement.id}>
          <p><span className="muted">{requirement.id}</span> <strong>{requirement.title}</strong>
            {requirement.from && <span className="muted review-from"> from {requirement.from}</span>}</p>
          {requirement.statement.map((line, index) => <p key={index}>{line}</p>)}
          {requirement.criteria.length > 0 && <details>
            <summary>{requirement.criteria.length === 1 ? '1 acceptance criterion' : requirement.criteria.length + ' acceptance criteria'}</summary>
            <ul className="review-lines">{requirement.criteria.map(criterion => <li key={criterion.id}>{criterion.text}</li>)}</ul>
          </details>}
        </li>)}
      </ul>
    </Part>
    <Part title="Scope" change={part('scope')}>
      <div className="review-scope">
        <div><h4>In</h4><Lines items={cr.scope.in} /></div>
        <div><h4>Out</h4><Lines items={cr.scope.out} /></div>
      </div>
    </Part>
    {cr.components.length > 0 && <Part title="Components" change={part('components')}>
      <ul className="review-chips">
        {cr.components.map(component => <li key={component.key} data-primary={component.primary}>
          {component.label}{component.primary && <span className="muted"> main</span>}
        </li>)}
      </ul>
    </Part>}
    {cr.constraints.length > 0 && <Part title="Constraints" change={part('constraints')}>
      <ul className="review-requirements">
        {cr.constraints.map((entry, index) => <li key={index}>
          <p>{entry.constraint}</p>
          {entry.why.length > 0 && <details><summary>Why</summary><Lines items={entry.why} /></details>}
        </li>)}
      </ul>
    </Part>}
  </article>;
}

function Plan({ plan, changes }: { plan: ReviewPlan; changes: Changes }) {
  return <section className="review-plan" aria-label="Epic plan">
    <h2>Epic plan</h2>
    <Part title="Goals" change={changes['plan.goals']}><Lines items={plan.goals} /></Part>
    {plan.nonGoals.length > 0 && <Part title="Not goals" change={changes['plan.nonGoals']}><Lines items={plan.nonGoals} /></Part>}
    {plan.risks.length > 0 && <Part title="Risks" change={changes['plan.risks']}>
      <ul className="review-requirements">
        {plan.risks.map((entry, index) => <li key={index}><p>{entry.risk}</p><p className="muted">{entry.mitigation}</p></li>)}
      </ul>
    </Part>}
    {plan.waves.length > 0 && <Part title="Order of work" change={changes['plan.waves']}>
      <ol className="review-waves">{plan.waves.map((wave, index) => <li key={index}>{wave.join(', ')}</li>)}</ol>
    </Part>}
  </section>;
}

function Understood({ review }: { review: Review }) {
  const [first, ...rest] = review.understood;
  if (!first) return null;
  return <Part title="What we understood" change={review.changes['understood']}>
    <p className="review-understood">{first}</p>
    {rest.length > 0 && <details><summary>Details</summary><Lines items={rest} /></details>}
  </Part>;
}

function Member({ review, titled }: { review: Review; titled: boolean }) {
  const { verdict, changes } = review;
  return <section className="review" aria-label={review.member.title}>
    {titled && <h2 className="review-member">{review.member.number && <span className="muted">{review.member.number} </span>}{review.member.title}</h2>}
    <Stage steps={review.steps} current={review.current} />
    <p className="review-status" role="status">{statusLine(review)}</p>
    {verdict && <Part title="Verdict" change={changes['verdict']}>
      <p><strong>{verdictWords(verdict)}</strong></p>
      <Lines items={verdict.reason} />
    </Part>}
    <Understood review={review} />
    {review.plan && <Plan plan={review.plan} changes={changes} />}
    {review.changeRequests.length > 0 && <section aria-label="Change requests">
      <h2>{review.changeRequests.length === 1 ? 'The change to make' : 'The changes to make'}</h2>
      {review.changeRequests.map(cr => <ChangeRequest key={cr.key} cr={cr} changes={changes} />)}
    </section>}
    {review.decisions.length > 0 && <section className="review-decisions" aria-label="Decisions">
      <header><h2>Decisions</h2><Badge change={changes['decisions']} /></header>
      <ul>
        {review.decisions.map((entry, index) => <li key={index}>
          <p><strong>{entry.decision}</strong> <span className="review-source" data-source={entry.source}>{sourceWords(entry.source)}</span></p>
          <p>{entry.chosen}</p>
          <p className="muted">{entry.reason}</p>
        </li>)}
      </ul>
    </section>}
  </section>;
}

export function ReviewView({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) return <p className="muted">There is no intake review for this request yet.</p>;
  return <div className="reviews">
    {reviews.map(review => <Member key={review.member.id} review={review} titled={reviews.length > 1} />)}
  </div>;
}
