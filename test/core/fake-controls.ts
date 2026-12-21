import type {
  SiteControl, SiteControlName, SiteRequestControls, SiteRequestDetail, SiteWorkPolicy, SiteWorkProposal,
} from '@/shared/core-api';
import type { Ids } from '../contracts/fixture';
import type { Publish } from './fake-events';
import { status } from './fake-progress';
import { receipts, refuse, type Handlers, type Scope } from './fake-wire';

const offered: SiteControl = { offered: true };
const refused = (reason: string): SiteControl => ({ offered: false, reason });

function proposal(id: string, projectId: string, kind: SiteWorkProposal['kind'], title: string, module: string): SiteWorkProposal {
  return {
    id, status: 'pending', kind, title, summary: title + ', as the ticket asks.', projectId,
    ticket: { id: id.slice(0, 6), name: title, url: 'https://example.monday.com/boards/1/pulses/' + id.slice(0, 6), module },
    proposedAt: new Date().toISOString(), decidedAt: null, byPolicy: false, workItem: null, filingFailed: false,
    accept: offered, decline: offered, retry: refused('Nothing is waiting to be filed again.'),
  };
}

export function controlHandlers(ids: Ids, rows: Map<string, SiteRequestDetail>, publish: Publish,
  file: (scope: Scope, item: SiteWorkProposal, projectId: string) => SiteRequestDetail) {
  const replay = receipts();
  const held = new Map<string, { by: string; at: string }>();
  let policy: SiteWorkPolicy = { version: 0, accept: 'manual', start: 'manual', release: 'manual', paused: [] };
  const proposals = [
    proposal(crypto.randomUUID(), ids.project, 'bug', 'Rate missing on the compact card', 'Card layout'),
    proposal(crypto.randomUUID(), ids.project, 'request', 'Retry a failed feed load', 'Data feed'),
    proposal(crypto.randomUUID(), ids.otherProject, 'tech_debt', 'Remove the old sort code', 'Search'),
  ];

  function owner({ role }: Scope) {
    if (role !== 'owner') refuse('NOT_ALLOWED');
  }
  function controls(row: SiteRequestDetail): SiteRequestControls {
    const { bucket, station } = row.status;
    const hold = held.get(row.id) ?? null;
    const live = bucket !== 'done';
    const built = station === 'build' || station === 'final_review';
    const start = bucket === 'not_started' || station === 'queued' ? offered
      : station === 'intake' ? refused('The analysis is still running.') : refused(live ? 'It has started already.' : 'It is finished.');
    return {
      version: JSON.stringify([row.status.label, row.status.station, hold]),
      start: hold ? refused('It is on hold. Resume it first.') : start,
      hold: hold ? refused('It is on hold already.') : live ? offered : refused('It is finished.'),
      resume: hold ? offered : refused('It is not on hold.'),
      cancel: !live ? refused('It is finished.') : built ? refused('The work is built; ask the delivery team.') : offered,
      release: hold ? refused('It is on hold. Resume it first.') : station === 'final_review' ? offered : refused('Nothing is waiting to be released.'),
      held: hold, preview: station === 'final_review' ? 'https://preview.example/' + row.id : null,
    };
  }
  function decorate({ role }: Scope, data: SiteRequestDetail) {
    const hold = held.get(data.id);
    if (hold && data.status.bucket !== 'done') {
      Object.assign(data.status, { label: 'On hold', held: true, waitingOn: null, sentence: 'On hold by ' + hold.by + '.', changedAt: hold.at });
    } else if (data.status.bucket === 'not_started') {
      Object.assign(data.status, { start: policy.start === 'auto' ? 'itself' : 'you' });
    }
    if (role === 'owner') data.controls = controls(rows.get(data.id)!);
  }
  function act(name: SiteControlName) {
    return (scope: Scope & { body: { opId: string; version: string } }) => {
      owner(scope);
      const row = rows.get(scope.id);
      if (!row) refuse('NOT_FOUND');
      return replay(scope.actor, name + ':' + row.id, scope.body, () => {
        const current = controls(row);
        if (current.version !== scope.body.version) refuse('INVALID', 'stale_version');
        const offer = current[name];
        if (!offer.offered) refuse('INVALID', 'not_offered', offer.reason);
        const at = new Date().toISOString();
        if (name === 'hold') held.set(row.id, { by: 'Alex Chen', at });
        if (name === 'resume') held.delete(row.id);
        if (name === 'start') row.status = status('design', at);
        if (name === 'release') row.status = status('done', at);
        if (name === 'cancel') row.status = { ...status('done', at), label: 'Canceled', sentence: 'This request was canceled.' };
        publish({ type: 'request.changed', id: row.id }, row.projectIds[0]);
        return { data: { act: name, done: [row.id], controls: controls(row) } };
      });
    };
  }
  function proposalAt(scope: Scope) {
    owner(scope);
    const item = proposals.find(entry => entry.id === scope.id);
    if (!item) refuse('NOT_FOUND');
    return item;
  }
  function decided(item: SiteWorkProposal) {
    Object.assign(item, { decidedAt: new Date().toISOString(), accept: refused('It is decided already.'), decline: refused('It is decided already.') });
    publish({ type: 'work_proposal.changed', id: item.id }, item.projectId, 'owner');
    return { data: structuredClone(item) };
  }
  function pending(item: SiteWorkProposal) {
    if (item.status !== 'pending') refuse('INVALID', 'not_offered', 'It is decided already.');
  }
  const handlers: Handlers = {
    startRequest: act('start'), holdRequest: act('hold'), resumeRequest: act('resume'),
    cancelRequest: act('cancel'), releaseRequest: act('release'),
    workPolicy(scope) {
      owner(scope);
      return { data: policy };
    },
    saveWorkPolicy(scope) {
      owner(scope);
      const { version, accept, start, release } = scope.body;
      const change = { version, accept, start, release };
      return replay(scope.actor, 'policy', scope.body, () => {
        if (change.version !== policy.version) refuse('INVALID', 'stale_version');
        policy = { ...change, version: policy.version + 1, paused: [] };
        return { data: policy };
      });
    },
    workProposals(scope) {
      owner(scope);
      const ordered = proposals.toSorted((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
      return { data: { proposals: structuredClone(ordered) } };
    },
    acceptWorkProposal(scope) {
      const item = proposalAt(scope);
      return replay(scope.actor, 'accept:' + item.id, scope.body, () => {
        pending(item);
        const projectId = scope.body.projectId ?? item.projectId;
        if (![ids.project, ids.otherProject].includes(projectId)) refuse('INVALID', 'not_offered', 'That project is not one of this product’s.');
        const made = file(scope, item, projectId);
        Object.assign(item, { status: 'accepted', projectId, workItem: { id: made.id, number: made.number ?? made.id } });
        return decided(item);
      });
    },
    declineWorkProposal(scope) {
      const item = proposalAt(scope);
      return replay(scope.actor, 'decline:' + item.id, scope.body, () => {
        pending(item);
        item.status = 'declined';
        return decided(item);
      });
    },
    retryWorkProposal(scope) {
      const item = proposalAt(scope);
      return replay(scope.actor, 'file:' + item.id, scope.body, () => refuse('INVALID', 'not_offered', item.retry.offered ? undefined : 'Nothing is waiting to be filed again.'));
    },
  };
  return { handlers, decorate };
}
