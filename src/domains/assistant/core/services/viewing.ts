import type { Viewing } from '../ports/assistant';
import { maxViewing } from './conversation';

export type Seen = Viewing & { label: string };
export type Labels = { areas: Record<string, string>; requests: Record<string, string> };

export function viewingOf(pathname: string, area: string | null, labels: Labels): Seen[] {
  const seen: Seen[] = [];
  const request = /^\/[^/]+\/work\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (request && request !== 'new') {
    const id = decodeURIComponent(request);
    seen.push({ kind: 'request', id, label: labels.requests[id] ?? 'This request' });
  }
  if (area && labels.areas[area]) seen.push({ kind: 'area', id: area, label: labels.areas[area] });
  return seen.slice(0, maxViewing);
}

export function viewingLine(seen: Seen[]) {
  return seen.map(item => (item.kind === 'area' ? 'Area ' : 'Request ') + item.label).join(', ');
}
