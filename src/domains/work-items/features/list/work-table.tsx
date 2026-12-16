import type { MouseEvent } from 'react';
import type { Area } from '../../../areas/core/ports/areas';
import type { Row } from '../../core/ports/work';
import type { ListSettings } from '../../core/ports/settings';
import { groupRows } from '../../core/services/groups';
import { areaPath } from '../../core/services/areas';
import { FoldRow } from '@/shared/ui/controls';
import { day } from '@/shared/primitives/date';
import { requestUrl } from '../links';
import { StatusLabel, StatusLine } from '../status';
import './table.css';

type Props = {
  place: string;
  stations: string[];
  areas: Area[];
  rows: Row[];
  settings: ListSettings;
  onPreview: (row: Row, event: MouseEvent<HTMLAnchorElement>) => void;
};

export function WorkTable({ place, stations, areas, rows, settings, onPreview }: Props) {
  const line = settings.view === 'Line';
  const groups = groupRows(settings.grouping, rows, areas, settings.areas);
  const nested = settings.grouping === 'Area';

  return <table className="work-table" data-line={line} aria-label="Work">
    <thead><tr>
      <th className="area-cell">Area</th>
      <th className="number-cell">No.</th>
      <th>Work</th>
      {!line && <th className="author-cell">Asked by</th>}
      <th className="status-cell">{line ? <span className="station-names">
        {stations.map(name => <span key={name}>{name}</span>)}
      </span> : 'Status'}</th>
      {!line && <th className="changed-cell">Changed</th>}
    </tr></thead>
    {groups.map(group => <FoldRow key={settings.grouping + group.id} name={group.name} count={group.count} columns={line ? 4 : 6}>
      {group.sections.flatMap(section => section.rows.map((row, index) =>
        <tr key={section.id + '/' + row.id} className="work-row">
          <td className="area-cell">{nested ? index === 0 && section.name
            : row.areas.map(id => areaPath(areas, id).at(-1)).join(', ') || 'No area yet'}</td>
          <td className="number-cell">{row.number ?? ''}</td>
          <td className="title-cell">
            <a href={requestUrl(place, row.id)} onClick={event => onPreview(row, event)}>{row.title}</a> <span>{row.kind}</span>
          </td>
          {!line && <td className="author-cell">{(row.creator?.name ?? 'Unknown')}</td>}
          <td className="status-cell">{line ? <StatusLine status={row.status} stations={stations} />
            : <StatusLabel status={row.status} />}</td>
          {!line && <td className="changed-cell">{row.status.changed && <time dateTime={row.status.changed}>{day(row.status.changed)}</time>}</td>}
        </tr>))}
    </FoldRow>)}
  </table>;
}
