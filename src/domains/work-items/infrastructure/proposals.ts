import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Control } from '../core/ports/controls';
import type { Proposal, Proposals } from '../core/ports/proposals';

export type ProposalRecord = Omit<Proposal, 'accept' | 'decline' | 'retry'>;

export const proposalReasons = {
  decided: 'It is decided already.',
  nothingToFile: 'Nothing is waiting to be filed again.',
  outsideProduct: 'That project is not one of this product’s.',
};

function ticket(id: string, name: string, module: string) {
  return { id, name, module, url: 'https://example.monday.com/boards/4120/pulses/' + id };
}

export function createProposalState(productId: string): ProposalRecord[] {
  if (productId !== 'visuals') return [];
  const base = { status: 'pending', decidedAt: null, byPolicy: false, workItem: null, filingFailed: false } as const;
  return [
    {
      ...base, id: 'proposal-rate-compact', kind: 'Bug', title: 'Rate missing on the compact card',
      summary: 'On the compact card the interest rate is not shown at all when the product name is long.',
      ticket: ticket('7012', 'Rate gone on compact cards', 'Card layout'), projectId: 'web', proposedAt: '2026-12-15T09:20:00Z',
    },
    {
      ...base, id: 'proposal-feed-retry', kind: 'Request', title: 'Retry a failed feed load by itself',
      summary: 'When the nightly feed load fails, try it again once before anyone is told.',
      ticket: ticket('7031', 'Feed load should retry', 'Release loading'), projectId: 'feed', proposedAt: '2026-12-14T16:05:00Z',
    },
    {
      ...base, id: 'proposal-old-sort', kind: 'Tech debt', title: 'Remove the old sort code',
      summary: 'The list still carries a sort that nothing calls since the new search.',
      ticket: ticket('6988', 'Old sort still in the list', 'Compare and search'), projectId: 'web', proposedAt: '2026-12-12T11:40:00Z',
    },
  ];
}

const offered: Control = { offered: true };
const refused = (reason: string): Control => ({ offered: false, reason });

export function viewOf(record: ProposalRecord): Proposal {
  const pending = record.status === 'pending';
  const unfiled = record.status === 'accepted' && record.workItem === null && record.filingFailed;
  return {
    ...structuredClone(record),
    accept: pending ? offered : refused(proposalReasons.decided),
    decline: pending ? offered : refused(proposalReasons.decided),
    retry: unfiled ? offered : refused(proposalReasons.nothingToFile),
  };
}

type Decide = (operationId: string, id: string, accept: boolean) => Proposal;

type Options = {
  records: ProposalRecord[];
  allowed: boolean;
  projects: string[];
  once: Once;
  file: (record: ProposalRecord, projectId: string) => { id: string; number: string };
  changed: (id: string) => void;
  now: () => string;
};

export function sampleProposals({ records, allowed, projects, once, file, changed, now }: Options): Proposals & { pending(): Proposal[]; decideNow: Decide } {
  function find(id: string) {
    if (!allowed) throw new SiteError('NOT_ALLOWED');
    const record = records.find(item => item.id === id && projects.includes(item.projectId));
    if (!record) throw new SiteError('NOT_FOUND');
    return record;
  }
  function decide(operationId: string, command: string, id: string, payload: unknown, run: (record: ProposalRecord) => void) {
    const record = find(id);
    return once(operationId, command, id, payload, () => {
      const offer = viewOf(record)[command === 'proposal:file' ? 'retry' : command === 'proposal:accept' ? 'accept' : 'decline'];
      if (!offer.offered) throw new SiteError('INVALID', offer.reason, undefined, 'not_offered');
      run(record);
      changed(id);
      return viewOf(record);
    });
  }
  const decideNow: Decide = (operationId, id, accept) => accept
    ? decide(operationId, 'proposal:accept', id, { projectId: null }, record => {
      Object.assign(record, { status: 'accepted', decidedAt: now(), workItem: file(record, record.projectId) });
    })
    : decide(operationId, 'proposal:decline', id, { reason: null }, record => {
      Object.assign(record, { status: 'declined', decidedAt: now() });
    });
  return {
    pending() {
      if (!allowed) throw new SiteError('NOT_ALLOWED');
      return records.filter(item => item.status === 'pending' && projects.includes(item.projectId)).map(viewOf);
    },
    decideNow,
    async list() {
      if (!allowed) throw new SiteError('NOT_ALLOWED');
      return records.filter(item => projects.includes(item.projectId))
        .toSorted((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.proposedAt.localeCompare(a.proposedAt))
        .map(viewOf);
    },
    async accept(operationId, id, projectId) {
      return decide(operationId, 'proposal:accept', id, { projectId: projectId ?? null }, record => {
        if (projectId !== undefined && !projects.includes(projectId)) {
          throw new SiteError('INVALID', proposalReasons.outsideProduct, undefined, 'not_offered');
        }
        const destination = projectId ?? record.projectId;
        Object.assign(record, { status: 'accepted', decidedAt: now(), projectId: destination, workItem: file(record, destination) });
      });
    },
    async decline(operationId, id, reason) {
      return decide(operationId, 'proposal:decline', id, { reason: reason ?? null }, record => {
        Object.assign(record, { status: 'declined', decidedAt: now() });
      });
    },
    async retry(operationId, id) {
      return decide(operationId, 'proposal:file', id, {}, record => {
        Object.assign(record, { filingFailed: false, workItem: file(record, record.projectId) });
      });
    },
  };
}
