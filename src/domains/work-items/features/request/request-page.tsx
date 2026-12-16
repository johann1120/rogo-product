import type { ReactNode } from 'react';
import type { Area } from '../../../areas/core/ports/areas';
import { workUrl } from '../links';
import type { RequestItem, Summary } from '../../core/ports/work';
import { areaPath, unassigned } from '../../core/services/areas';
import { day } from '@/shared/primitives/date';
import { RelatedList } from './related';
import { StatusLabel } from '../status';
import './request.css';

type Props = { place: string; row: RequestItem; areas: Area[]; similar: Summary[]; nearby: Summary[]; lead?: string; updates?: ReactNode; children: ReactNode };

export function RequestPage({ place, row, areas, similar, nearby, lead, updates, children }: Props) {
  const paths = row.areas.map(id => areaPath(areas, id).join(' / '));
  return <>
    <a href={workUrl(place)} className="back">‹ Back to Work</a>
    <div className="request">
      <article>
        <p className="muted">{row.kind} {row.number ?? row.reference}</p>
        <h1 className="title">{row.title}</h1>
        <p className="muted">
          Asked by {row.creator?.me ? 'you' : (row.creator?.name ?? 'Unknown')} on <time dateTime={row.asked}>{day(row.asked)}</time> · {paths.join(', ') || unassigned.name}
        </p>
        <StatusLabel status={row.status} />
        <p className="lead">{lead ?? row.status.summary}</p>
        {children}
      </article>
      <aside>
        <h2>The request</h2>
        <blockquote>{row.text}</blockquote>
        {row.expected && <p><strong>Expected result</strong> {row.expected}</p>}
        {updates ?? (row.files.length > 0 && <ul className="attachments" aria-label="Attachments">
          {row.files.map(({ name, id }) => <li key={id}>{name}</li>)}
        </ul>)}
        <RelatedList place={place} title="Similar requests" items={similar} />
        <RelatedList place={place} title="Also in flight in these areas" items={nearby} />
      </aside>
    </div>
  </>;
}
