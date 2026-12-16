import type { Summary } from '../../core/ports/work';
import { StatusLabel } from '../status';
import { requestUrl } from '../links';
import './related.css';

export function RelatedList({ place, title, items }: { place: string; title: string; items: Summary[] }) {
  if (!items.length) return null;
  return <section className="related" aria-label={title}>
    <h3>{title} <span>{items.length}</span></h3>
    {items.map(item => <a key={item.id} href={requestUrl(place, item.id)}>
      {item.title}
      <span className="related-meta"><StatusLabel status={item.status} /> {item.number}</span>
    </a>)}
  </section>;
}
