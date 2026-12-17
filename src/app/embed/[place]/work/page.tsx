import { resolvePlace, type Route } from '@/app/resolve';
import { extensions } from '@/app/extensions';
import { StatusLabel } from '@/domains/work-items/features/status';
import './embed.css';
import { requestUrl, workUrl } from '@/domains/work-items/features/links';

export default async function Embed({ params }: { params: Promise<Route> }) {
  const { place: key } = await params;
  const link = <a href={workUrl(key)} target="_blank" rel="noopener noreferrer">Open Work in a new tab</a>;
  try {
    const { place, work } = await resolvePlace(key);
    const { workTitle, theme } = extensions(place);
    const { rows } = await work.list();
    return <main className="embedded" style={theme as React.CSSProperties}>
      <header><h1 className="title">{workTitle}</h1>{link}</header>
      {rows.length ? <ul>{rows.map(row => <li key={row.id}>
        <a target="_blank" rel="noopener noreferrer" href={requestUrl(key, row.id)}>
          <span className="muted">{row.number}</span>{row.title}
        </a>
        <div><StatusLabel status={row.status} /></div>
      </li>)}</ul> : <p>No requests yet.</p>}
    </main>;
  } catch {
    return <main>{link}</main>;
  }
}
