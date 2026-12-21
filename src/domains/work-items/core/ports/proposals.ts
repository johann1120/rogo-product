import type { Control } from './controls';

export type ProposalTicket = { id: string; name: string | null; url: string | null; module: string | null };
export type Proposal = {
  id: string;
  status: 'pending' | 'accepted' | 'declined';
  kind: 'Bug' | 'Request' | 'Tech debt';
  title: string;
  summary: string | null;
  ticket: ProposalTicket | null;
  projectId: string;
  proposedAt: string;
  decidedAt: string | null;
  byPolicy: boolean;
  workItem: { id: string; number: string } | null;
  filingFailed: boolean;
  accept: Control;
  decline: Control;
  retry: Control;
};

export interface Proposals {
  list(): Promise<Proposal[]>;
  accept(operationId: string, id: string, projectId?: string): Promise<Proposal>;
  decline(operationId: string, id: string, reason?: string): Promise<Proposal>;
  retry(operationId: string, id: string): Promise<Proposal>;
}
