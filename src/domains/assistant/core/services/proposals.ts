import type { Proposal, ProposalPart, Turn } from '../ports/assistant';

export function proposalSummary(summary: string): Pick<Proposal, 'summary' | 'parts'> {
  const [lead, ...lines] = summary.split(' · ');
  if (!lead || !/^Create the (request|bug) “[^“”]+”$/.test(lead) || !lines.length) return { summary };
  const parts: ProposalPart[] = [];
  for (const line of lines) {
    const labels = line.match(/“[^“”]+”/g);
    if (!labels?.[0]) return { summary };
    const [title, ...after] = labels;
    if (line !== title + (after.length ? ' waits for ' + after.join(', ') : '')) return { summary };
    parts.push({ title: title.slice(1, -1), waitsFor: after.map(name => name.slice(1, -1)) });
  }
  return { summary: lead, parts };
}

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
