'use client';

import { useEffect, useRef, useState } from 'react';
import type { Result } from '@/shared/primitives/errors';
import type { Proposal } from '../../core/ports/proposals';
import type { ProjectAreas } from '../../core/ports/work';
import { Popover } from '@/shared/ui/controls';
import { day } from '@/shared/primitives/date';
import { requestUrl } from '../links';
import '../request/controls.css';
import './proposals.css';

type Act = (operation: string) => Promise<Result<Proposal>>;
export type ProposalActions = {
  accept: (id: string, operation: string, projectId?: string) => Promise<Result<Proposal>>;
  decline: (id: string, operation: string) => Promise<Result<Proposal>>;
  retry: (id: string, operation: string) => Promise<Result<Proposal>>;
};

type Props = { place: string; proposals: Proposal[]; projects: ProjectAreas[]; actions: ProposalActions };

export function ProposalList({ place, proposals, projects, actions }: Props) {
  const [changed, setChanged] = useState<Record<string, Proposal>>({});
  const shown = proposals.map(item => changed[item.id] ?? item);
  if (!shown.length) return <p role="status" className="empty">Nothing is proposed. Proposals from the ticket board show here.</p>;
  return <ul className="proposals" aria-label="Proposed work">
    {shown.map(item => <ProposalRow key={item.id} place={place} item={item} projects={projects} actions={actions}
      update={next => setChanged(current => ({ ...current, [next.id]: next }))} />)}
  </ul>;
}

function ProposalRow({ place, item, projects, actions, update }: {
  place: string; item: Proposal; projects: ProjectAreas[]; actions: ProposalActions; update: (next: Proposal) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirming, confirm] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef<{ key: string; id: string } | null>(null);
  const declineButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (confirming) keepButton.current?.focus();
    else if (opened.current) declineButton.current?.focus();
    opened.current = confirming;
  }, [confirming]);
  const others = projects.filter(project => project.projectId !== item.projectId);
  const home = projects.find(project => project.projectId === item.projectId)?.name;

  async function run(key: string, act: Act) {
    if (busy) return;
    if (operation.current?.key !== key) operation.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const result = await act(operation.current.id);
      if (result.error) setError(result.error.message);
      else {
        confirm(false);
        update(result.value);
      }
    } catch {
      setError('Couldn’t reach the delivery team. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <li className="proposal" data-status={item.status}>
    <div className="proposal-head">
      <h3>{item.title} <span className="kind">{item.kind}</span></h3>
      <p className="proposal-source">
        {item.ticket ? <>From {item.ticket.url
          ? <a href={item.ticket.url} target="_blank" rel="noopener noreferrer">{item.ticket.name ?? 'the ticket'}</a>
          : item.ticket.name ?? 'a ticket'}{item.ticket.module && <> in {item.ticket.module}</>}</> : 'Proposed'}
        {' on '}<time dateTime={item.proposedAt}>{day(item.proposedAt)}</time>{home && <> for {home}</>}
      </p>
    </div>
    {item.summary && <p className="proposal-summary">{item.summary}</p>}
    {item.status === 'pending' && !confirming && <div className="proposal-actions">
      <button type="button" className="primary" disabled={busy}
        onClick={() => run('accept', operation => actions.accept(item.id, operation))}>Accept</button>
      {others.length > 0 && <Popover label={'Accept “' + item.title + '” into another project'} trigger="Accept into…">
        {close => <ul className="proposal-projects">
          {others.map(project => <li key={project.projectId}><button type="button" disabled={busy} onClick={() => {
            close();
            void run('accept:' + project.projectId, operation => actions.accept(item.id, operation, project.projectId));
          }}>{project.name}</button></li>)}
        </ul>}
      </Popover>}
      <button type="button" ref={declineButton} className="control-quiet control-stop" disabled={busy}
        onClick={() => confirm(true)}>Decline</button>
    </div>}
    {item.status === 'pending' && confirming && <div className="control-confirm" role="group" aria-label={'Confirm decline of “' + item.title + '”'}>
      <p>Decline this proposal? It is gone for good and is not proposed again.</p>
      <div className="proposal-actions">
        <button type="button" className="control-danger" disabled={busy}
          onClick={() => run('decline', operation => actions.decline(item.id, operation))}>{busy ? 'Working…' : 'Decline'}</button>
        <button type="button" ref={keepButton} className="control-quiet" disabled={busy} onClick={() => confirm(false)}>Keep it</button>
      </div>
    </div>}
    {item.status === 'accepted' && <p className="proposal-outcome">
      {item.workItem ? <>Accepted{item.byPolicy && ' by itself'} as <a href={requestUrl(place, item.workItem.id)}>{item.workItem.number}</a>.</>
        : item.filingFailed ? <>Accepted, but it could not be filed.{' '}
          {item.retry.offered && <button type="button" className="text-action" disabled={busy}
            onClick={() => run('retry', operation => actions.retry(item.id, operation))}>File it again</button>}</>
          : 'Accepted. It is being filed.'}
    </p>}
    {item.status === 'declined' && <p className="proposal-outcome">Declined.</p>}
    {error && <p role="alert" className="control-error">{error}</p>}
  </li>;
}
