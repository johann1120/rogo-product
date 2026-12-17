import type { Row } from '../../core/ports/work';
import { requestUrl } from '../links';
import { Popover } from '@/shared/ui/controls';
import './waiting.css';

export function waitingOnYou(rows: Row[]) {
  return rows.filter(row => row.status.waitingOn === 'you').map(({ id, number, title }) => ({ id, number, title }));
}

type Waiting = ReturnType<typeof waitingOnYou>;

export function WaitingOnYou({ place, waiting }: { place: string; waiting: Waiting }) {
  if (!waiting.length) return <span className="waiting calm">Nothing waiting on you</span>;
  const count = waiting.length === 1 ? 'One request waits on you' : waiting.length + ' requests wait on you';
  return <div className="waiting">
    <Popover label="Waiting on you" align="right" trigger={<><span className="waiting-dot" aria-hidden />{count}</>}>
      <p className="waiting-head">Answer these so the work can go on.</p>
      <ul>
        {waiting.map(row => <li key={row.id}>
          <a href={requestUrl(place, row.id) + '#questions'}>
            {row.number && <span className="muted">{row.number}</span>} {row.title}
          </a>
        </li>)}
      </ul>
    </Popover>
  </div>;
}
