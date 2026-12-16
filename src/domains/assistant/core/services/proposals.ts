import type { Proposal, Turn } from '../ports/assistant';

export function proposalsOf(events: readonly Turn[]) {
  const proposals = new Map<string, Proposal>();
  for (const { proposal, decision, undoable } of events.toSorted((a, b) => a.sequence - b.sequence)) {
    if (proposal && !proposals.has(proposal.id)) proposals.set(proposal.id, proposal);
    if (decision) {
      const current = proposals.get(decision.id);
      if (current && current.status !== decision.outcome) {
        proposals.set(decision.id, { ...current, status: decision.outcome, canUndo: false });
      }
    }
    if (undoable) {
      const current = proposals.get(undoable);
      if (current?.status === 'accepted') proposals.set(undoable, { ...current, canUndo: true });
    }
  }
  return proposals;
}
