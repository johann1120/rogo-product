export type Local = { command: 'find' | 'status'; text: string };

export const commands = [
  { name: 'new', hint: 'Describe a new request' },
  { name: 'find', hint: 'Find requests by their words' },
  { name: 'status', hint: 'What is in flight and what waits on you' },
  { name: 'area', hint: 'Talk about an area' },
  { name: 'edit', hint: 'Change a request or a draft' },
] as const;

export function commandsFor(draft: string) {
  const typed = /^\/(\w*)$/.exec(draft)?.[1];
  if (typed === undefined) return [];
  return commands.filter(command => command.name.startsWith(typed.toLowerCase()));
}

export function localCommand(text: string): Local | null {
  const found = /^\/(find|status)(?:\s+|$)/i.exec(text);
  if (!found) return null;
  return { command: found[1]!.toLowerCase() as Local['command'], text: text.slice(found[0].length).trim() };
}

export function editDraft(proposal: { summary: string; reason: string }) {
  return '/edit ' + proposal.summary + '\n' + proposal.reason;
}

export const recentWindow = 40;

export function windowStart(count: number, shown: number, keep: number[]) {
  const start = Math.max(0, count - shown);
  const earliest = keep.length ? Math.min(...keep) : start;
  return Math.min(start, earliest);
}

export function dayOf(at: string | undefined, now: Date) {
  if (!at) return null;
  const day = new Date(at);
  if (Number.isNaN(day.getTime())) return null;
  const start = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((start(now) - start(day)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}

export function timeOf(at: string | undefined) {
  if (!at) return null;
  const time = new Date(at);
  return Number.isNaN(time.getTime()) ? null : time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
