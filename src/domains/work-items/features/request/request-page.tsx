import type { ReactNode } from 'react';
import type { Area } from '../../../areas/core/ports/areas';
import { requestUrl, workUrl } from '../links';
import { CopyLink } from '@/shared/ui/copy';
import type { RequestItem, Summary } from '../../core/ports/work';
import { areaPath, unassigned } from '../../core/services/areas';
import { day } from '@/shared/primitives/date';
import { RelatedList } from './related';
import { StatusLabel } from '../status';
import './request.css';

type Props = {
  place: string; area?: string | null; row: RequestItem; areas: Area[]; similar: Summary[]; nearby: Summary[]; lead?: string;
  updates?: ReactNode; controls?: ReactNode; children: ReactNode;
};

export function RequestPage({ place, area = null, row, areas, similar, nearby, lead, updates, controls, children }: Props) {
  const paths = row.areas.map(id => areaPath(areas, id).join(' / '));
  return <>
    <a href={workUrl(place, area)} className="back">‹ Back to Work</a>
    <div className="request">
      <article>
        <p className="muted request-ref">{row.kind} {row.number ?? row.reference} <CopyLink label="Copy link to this request" path={requestUrl(place, row.id)} /></p>
        <h1 className="title" data-row-field="title">{row.title}</h1>
        <p className="muted">
          Asked by {row.creator?.me ? 'you' : (row.creator?.name ?? 'Unknown')} on <time dateTime={row.asked}>{day(row.asked)}</time>
          <span data-row-field="area"> · {paths.join(', ') || unassigned.name}</span>
        </p>
        <div data-row-field="status"><StatusLabel status={row.status} /></div>
        {controls}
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
