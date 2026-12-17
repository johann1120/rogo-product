'use client';

import { useEffect, useRef, useState } from 'react';
import { Switch } from '@/shared/ui/controls';
import type { CreateProps as Props } from '../../core/ports/extensions';
import type { Draft } from '../../core/ports/writes';
import type { Summary } from '../../core/ports/work';
import { kinds } from '../../core/services/validation';
import { areaPath } from '../../core/services/areas';
import { RelatedList } from '../request/related';
import { requestUrl, workUrl } from '../links';
import './create.css';

function Matches({ place, query, similarAction }: Pick<Props, 'similarAction' | 'place'> & {
  query: string;
}) {
  const [matches, setMatches] = useState<Summary[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    setMatches([]);
    setMessage('');
    if (!query) return;
    const timer = setTimeout(async () => {
      try {
        const result = await similarAction(query);
        if (!active) return;
        if (result.error) setMessage(result.error.message + (result.error.retryAt ? ' Try again at ' + result.error.retryAt : ''));
        else if (result.value.length) setMatches(result.value);
        else setMessage('No similar requests found.');
      } catch {
        if (active) setMessage('Similar requests are unavailable.');
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, similarAction]);
  return <aside aria-live="polite">
    {matches.length ? <RelatedList place={place} title="Similar requests" items={matches} /> :
      <><h2>Similar requests</h2><p className="muted">{message || (query
        ? 'Looking for similar work…' : 'Start typing to check for similar work.')}</p></>}
  </aside>;
}

export function NewRequest({ place, areas, createAction, similarAction, open = url => location.assign(url) }: Props) {
  const [kind, setKind] = useState<Draft['kind']>('Request');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const last = useRef<{ payload: string; id: string } | null>(null);

  return <>
    <a className="back" href={workUrl(place)}>‹ Back to Work</a>
    <h1 className="title new-title">New request</h1>
      <div className="new-request">
        <form className="editor" onSubmit={async event => {
          event.preventDefault();
          if (busy) return;
          const data = new FormData(event.currentTarget);
          const draft = { kind, title, text: body, areas: data.getAll('area').map(String),
            expected: data.get('expected')?.toString() };
          const payload = JSON.stringify(draft);
          if (last.current?.payload !== payload) last.current = { payload, id: crypto.randomUUID() };
          setBusy(true);
          try {
            const result = await createAction(last.current.id, draft);
            if (result.error) setError(result.error.message);
            else open(requestUrl(place, result.value));
          } catch {
            setError('Couldn’t send your request. Try again.');
          } finally {
            setBusy(false);
          }
        }}>
          <Switch label="Kind" options={Object.keys(kinds).map(value => ({ value: value as Draft['kind'] }))}
            value={kind} onChange={setKind} />
          <label>Title<input required maxLength={160} value={title} onChange={e => setTitle(e.target.value)}
            placeholder="In one line" /></label>
          <label>{kinds[kind].label}<textarea rows={4} required maxLength={5000} value={body}
            onChange={e => setBody(e.target.value)} /></label>
          {kinds[kind].expected && <label>Expected result<textarea required rows={2} maxLength={5000} name="expected" /></label>}
          <details><summary>Areas <span className="muted">(optional)</span></summary>
            {areas.map(area => <label className="area-choice" key={area.id}>
              <input type="checkbox" name="area" value={area.id} />{areaPath(areas, area.id).join(' / ')}
            </label>)}
          </details>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">Send request</button>
        </form>
        <Matches place={place} query={(title + ' ' + body).trim().slice(0, 2000)} similarAction={similarAction} />
      </div>
  </>;
}
