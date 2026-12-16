import { useEffect, useRef } from 'react';
import type { Row, Summary } from '../../core/ports/work';
import { RelatedList } from '../request/related';
import { requestUrl } from '../links';
import { StatusLabel } from '../status';

export function compactList() {
  return window.matchMedia('(max-width: 900px)');
}

export function Preview({ place, row, similar, close }: { place: string; row: Row; similar: Summary[]; close: () => void }) {
  const dismiss = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    dismiss.current?.focus();
    const phone = compactList();
    phone.addEventListener('change', close);
    return () => phone.removeEventListener('change', close);
  }, [close]);

  return <aside aria-label="Request preview" className="preview" onKeyDown={event => {
    if (event.key === 'Escape') close();
  }}>
    <header>
      {row.kind} {row.number ?? ''}
      <button type="button" ref={dismiss} aria-label="Close preview" onClick={close}>×</button>
    </header>
    <h2>{row.title}</h2>
    <p className="muted">Asked by {(row.creator?.name ?? 'Unknown')}</p>
    <StatusLabel status={row.status} />
    <p>{row.status.summary}</p>
    <h3>The request</h3>
    <blockquote>{row.text}</blockquote>
    <RelatedList place={place} title="Similar requests" items={similar} />
    <a className="primary" href={requestUrl(place, row.id)}>Open request</a>
  </aside>;
}
