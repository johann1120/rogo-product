import type { Area } from '../../../areas/core/ports/areas';
import type { Row } from '../../core/ports/work';
import type { ListSettings } from '../../core/ports/settings';
import { compareRows, rowArea, rowShows } from '../../core/services/list';
import { day } from '@/shared/primitives/date';
import { requestUrl } from '../links';
import { CopyLink } from '@/shared/ui/copy';
import { StartHint, StatusLabel, StatusLine } from '../status';
import './table.css';

type Props = {
  place: string;
  stations: string[];
  areas: Area[];
  rows: Row[];
  settings: ListSettings;
  area: string | null;
  selected?: string;
  owner?: boolean;
};

export function WorkTable({ place, stations, areas, rows, settings, area, selected, owner = false }: Props) {
  const line = settings.view === 'Line';
  const shows = rowShows(settings);

  return <table className="work-table" data-line={line} data-density={settings.density} aria-label="Work">
    <thead><tr>
      <th className="number-cell">No.</th>
      <th>Work</th>
      <th className="status-cell">{line ? <span className="station-names">
        {stations.map(name => <span key={name}>{name}</span>)}
      </span> : 'Status'}</th>
      {shows.updated && <th className="changed-cell">Changed</th>}
    </tr></thead>
    <tbody>
      {[...rows].sort(compareRows).map(row =>
        <tr key={row.id} className="work-row" aria-current={row.id === selected ? 'true' : undefined}>
          <td className="number-cell">{row.number ?? ''}<CopyLink className="row-copy" label={'Copy link to ' + row.title} path={requestUrl(place, row.id)} /></td>
          <td className="title-cell">
            <a href={requestUrl(place, row.id, area)}>{row.title}</a> <span className="kind">{row.kind}</span>
            <span className="row-area">{rowArea(row, areas, area)}</span>
          </td>
          <td className="status-cell">{line ? <StatusLine status={row.status} stations={stations} />
            : <StatusLabel status={row.status} />}<StartHint status={row.status} owner={owner} /></td>
          {shows.updated && <td className="changed-cell">
            {row.status.changed && <time dateTime={row.status.changed}>{day(row.status.changed)}</time>}
          </td>}
        </tr>)}
    </tbody>
  </table>;
}
