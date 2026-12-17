'use client';

import { useCallback, useRef, useState, type MouseEvent } from 'react';
import type { Area } from '../../../areas/core/ports/areas';
import type { Result } from '@/shared/primitives/errors';
import type { Row, Summary, WorkPage } from '../../core/ports/work';
import type { ListSettings } from '../../core/ports/settings';
import { counts, filterWork, search, type Scope } from '../../core/services/list';
import { Switch } from '@/shared/ui/controls';
import { AreaFilter, AreaTags } from './area-filter';
import { WorkTable } from './work-table';
import { groupings, type Grouping } from '../../core/services/groups';
import { activeSelection } from '../../core/services/areas';
import { Notice } from './notice';
import { compactList, Preview } from './preview';
import './list.css';

type Page = WorkPage & { similar: Record<string, Summary[]>; relatedNotice?: string };

type Props = {
  labels: { workTitle: string; areaPlural: string; flightLabel: string; openLabel: string; doneLabel: string };
  rows: Row[];
  similar: Page['similar'];
  relatedNotice?: string;
  olderDone: string | null;
  olderAction: (before: string) => Promise<Result<Page>>;
  stations: string[];
  areas: Area[];
  place: string;
  initial: ListSettings;
  saveAction: (value: ListSettings) => Promise<void | Result<void>>;
};

export function WorkList({ labels, rows: recent, similar: matches, relatedNotice, olderDone, olderAction, stations, areas, place, initial, saveAction }: Props) {
  const [pages, setPages] = useState<Page[]>([]);
  const notice = pages.at(-1)?.relatedNotice ?? relatedNotice;
  const [loading, setLoading] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const rows = [...recent, ...pages.flatMap(page => page.rows)];
  const similar: Page['similar'] = Object.assign({}, matches, ...pages.map(page => page.similar));
  const cursor = pages.length ? pages.at(-1)!.olderDone : olderDone;
  async function showOlder() {
    if (!cursor || loading) return;
    setLoading(true);
    try {
      const page = await olderAction(cursor);
      setOlderFailed(!!page.error);
      if (!page.error) setPages(current => [...current, page.value]);
    } catch {
      setOlderFailed(true);
    } finally {
      setLoading(false);
    }
  }
  const [scope, setScope] = useState<Scope>('flight');
  const [query, setQuery] = useState('');
  const [saved, setSettings] = useState(initial);
  const settings = { ...saved, areas: activeSelection(saved.areas, areas) };
  const [failed, setFailed] = useState(false);
  const [previewId, setPreview] = useState<string | null>(null);
  const preview = rows.find(row => row.id === previewId);
  const opener = useRef<HTMLAnchorElement | null>(null);
  const close = useCallback(() => {
    setPreview(null);
    opener.current?.focus({ preventScroll: true });
  }, []);
  const mine = settings.who === 'Mine';
  const pool = filterWork(rows, areas, [], mine);
  const filtered = filterWork(pool, areas, settings.areas);
  const areaOptions = { areas, chosen: settings.areas, update: (ids: string[]) => change({ areas: ids }) };
  const totals = counts(filtered);
  const visible = search(filtered, areas, scope, query);

  function previewRow(row: Row, event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || compactList().matches) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    setPreview(row.id);
  }

  function change(patch: Partial<ListSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveAction(next).then(result => setFailed(!!result?.error), () => setFailed(true));
  }

  return <>
    <h1 className="title">{labels.workTitle}</h1>
    <p className="work-summary">{totals.flight} in flight, {totals.open} not started, {totals.done} done</p>
    {notice && <p className="muted" role="status">{notice}</p>}
    <Notice place={place} rows={rows} />
    <div className="filters">
      <Switch label="Whose work" options={[{ value: 'Mine' }, { value: 'Everyone' }]}
        value={settings.who} onChange={who => change({ who })} />
      <Switch label="Show" value={scope} onChange={setScope} options={[
        { value: 'flight', label: labels.flightLabel, count: totals.flight },
        { value: 'open', label: labels.openLabel, count: totals.open },
        { value: 'done', label: labels.doneLabel, count: totals.done },
        { value: 'all', label: 'All', count: totals.all },
      ]} />
      <AreaFilter label={labels.areaPlural} {...areaOptions} pool={search(pool, areas, scope, '')} />
      <label className="word-filter">
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="8" cy="8" r="6" /><path d="m13 13 5 5" />
        </svg>
        <input type="search" aria-label="Filter by words" placeholder="Filter by words" value={query}
          onChange={event => setQuery(event.target.value)} />
      </label>
      <label className="group-by">Group by
        <select value={settings.grouping} onChange={event => change({ grouping: event.target.value as Grouping })}>
          {Object.keys(groupings).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <Switch label="Show status as" options={[{ value: 'Label' }, { value: 'Line' }]}
        value={settings.view} onChange={view => change({ view })} />
    </div>
    <AreaTags {...areaOptions} />
    {failed && <p role="alert">Couldn’t remember your settings. Try making your selection again.</p>}
    {visible.length ? <WorkTable place={place} onPreview={previewRow} stations={stations} rows={visible} areas={areas} settings={settings} /> :
      <p role="status" className="empty">
        {query.trim() ? 'No work matches those words.' : mine ? 'Nothing of yours here.' : 'No work here.'}{' '}
        {query && <button className="text-action" onClick={() => setQuery('')}>Clear filter</button>}{' '}
        {mine && <button className="text-action" onClick={() => change({ who: 'Everyone' })}>Show everyone’s work</button>}
      </p>}
    {cursor && (scope === 'done' || scope === 'all') && <button className="text-action" disabled={loading} onClick={showOlder}>Show older</button>}
    {olderFailed && <p role="alert">Couldn’t load older work. Try again.</p>}
    {preview && <Preview place={place} key={preview.id} row={preview} close={close}
      similar={similar[preview.id] ?? []} />}
  </>;
}
