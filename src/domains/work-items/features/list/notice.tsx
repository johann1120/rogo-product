import type { Row } from '../../core/ports/work';
import { requestUrl } from '../links';

export function Notice({ place, rows }: { place: string; rows: Row[] }) {
  const waiting = rows.filter(row => row.status.waitingOn === 'you');
  if (!waiting.length) return null;

  return <aside className="notice" aria-label="Needs your answer">
    <strong>{waiting.length === 1 ? 'One request needs your answer' : waiting.length + ' requests need your answer'}</strong>
    {waiting.map(row => <a key={row.id} href={requestUrl(place, row.id) + '#questions'}>{row.title}</a>)}
  </aside>;
}
