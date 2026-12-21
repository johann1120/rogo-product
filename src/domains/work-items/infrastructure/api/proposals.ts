import type { SiteApi, SiteWorkProposal } from '@/shared/core-api';
import type { Proposal, Proposals } from '../../core/ports/proposals';

type Place = { productId: string };

const kinds: Record<SiteWorkProposal['kind'], Proposal['kind']> = { bug: 'Bug', request: 'Request', tech_debt: 'Tech debt' };

export function proposalOf(value: SiteWorkProposal): Proposal {
  return { ...value, kind: kinds[value.kind] };
}

export function apiProposals(call: SiteApi['call'], place: Place): Proposals {
  const params = { productId: place.productId };
  return {
    async list() {
      const { data } = await call('workProposals', { params });
      return data.proposals.map(proposalOf);
    },
    async accept(opId, id, projectId) {
      const { data } = await call('acceptWorkProposal', { params: { ...params, id }, body: { opId, ...(projectId && { projectId }) } });
      return proposalOf(data);
    },
    async decline(opId, id, reason) {
      const { data } = await call('declineWorkProposal', { params: { ...params, id }, body: { opId, ...(reason && { reason }) } });
      return proposalOf(data);
    },
    async retry(opId, id) {
      const { data } = await call('retryWorkProposal', { params: { ...params, id }, body: { opId } });
      return proposalOf(data);
    },
  };
}
