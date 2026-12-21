'use client';

import { useId, useState } from 'react';
import type { Area } from '../../../areas/core/ports/areas';
import type { Result } from '@/shared/primitives/errors';
import type { ProjectAreas, Row, Summary, WorkPage } from '../../core/ports/work';
import type { ListSettings } from '../../core/ports/settings';
import { counts, filterWork, search } from '../../core/services/list';
import { shownBuckets } from '../../core/services/settings';
import type { Bucket } from '../../../progress/core/ports/progress';
import { areaPath } from '../../core/services/areas';
import { matchesProjects, type Choice } from '../../core/services/projects';
import { Switch } from '@/shared/ui/controls';
import { ProjectFilter } from './project-filter';
import { WorkTable } from './work-table';
import { ProposalList, type ProposalActions } from './proposals';
import type { Proposal } from '../../core/ports/proposals';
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
  projects: ProjectAreas[];
  area: string | null;
  selected?: string;
  place: string;
  initial: ListSettings;
  saveAction: (value: ListSettings) => Promise<void | Result<void>>;
  owner?: boolean;
  proposals?: Proposal[] | null;
  proposalActions?: ProposalActions;
};

export function WorkList({
  labels, rows: recent, relatedNotice, olderDone, olderAction, stations, areas, projects, area, selected, place, initial, saveAction,
  owner = false, proposals = null, proposalActions,
}: Props) {
  const [proposed, setProposed] = useState(false);
  const pending = proposals?.filter(item => item.status === 'pending').length ?? 0;
  const titleId = useId();
  const Heading = selected ? 'h2' : 'h1';
  const [pages, setPages] = useState<Page[]>([]);
  const notice = pages.at(-1)?.relatedNotice ?? relatedNotice;
  const [loading, setLoading] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const rows = [...recent, ...pages.flatMap(page => page.rows)];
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
  const [query, setQuery] = useState('');
  const [chosen, choose] = useState<Choice[]>([]);
  const [settings, setSettings] = useState(initial);
  const [failed, setFailed] = useState(false);
  const picked = areas.find(found => found.id === area);
  const mine = settings.who === 'Mine';
  const inArea = filterWork(rows, areas, picked ? [picked.id] : [], mine);
  const base = inArea.filter(row => matchesProjects(row, chosen));
  const totals = counts(base);
  const { show } = settings;
  const visible = search(base, areas, show, query, projects);
  const narrowed = !!query.trim() || chosen.length > 0;

  function change(patch: Partial<ListSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveAction(next).then(result => setFailed(!!result?.error), () => setFailed(true));
  }

  function toggle(bucket: Bucket | 'all') {
    setProposed(false);
    if (bucket === 'all') return change({ show: [] });
    change({ show: shownBuckets(show.includes(bucket) ? show.filter(item => item !== bucket) : [...show, bucket]) });
  }

  function clearFilter() {
    setQuery('');
    choose([]);
  }

  const scopes = [
    { value: 'flight', label: labels.flightLabel, count: totals.flight },
    { value: 'open', label: labels.openLabel, count: totals.open },
    { value: 'done', label: labels.doneLabel, count: totals.done },
    { value: 'all', label: 'All', count: totals.all },
  ] as const;

  return <section className="work-list" aria-labelledby={titleId}>
    <header className="list-head">
      <div className="list-name">
        {picked?.parentId && <p className="crumb">{areaPath(areas, picked.parentId).join(' / ')}</p>}
        <Heading className="title" id={titleId}>{picked?.name ?? labels.workTitle}</Heading>
      </div>
      <div className="list-view">
        <Switch label="Whose work" options={[{ value: 'Mine' }, { value: 'Everyone' }]}
          value={settings.who} onChange={who => change({ who })} />
        <Switch label="Show status as" options={[{ value: 'Label' }, { value: 'Line' }]}
          value={settings.view} onChange={view => change({ view })} />
        <Switch label="Row density" options={[{ value: 'Comfortable', label: 'Rows' }, { value: 'Condensed' }]}
          value={settings.density} onChange={density => change({ density })} />
      </div>
    </header>
    <div className="list-tools">
      <label className="word-filter">
        <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="8" cy="8" r="6" /><path d="m13 13 5 5" />
        </svg>
        <input type="search" aria-label="Filter by words" placeholder="Filter" value={query}
          onChange={event => setQuery(event.target.value)} />
      </label>
      <ProjectFilter projects={projects} chosen={chosen} update={choose} pool={search(inArea, areas, show, '')} />
      <div role="group" aria-label="Show" className="pills">
        {scopes.map(option => <button key={option.value} type="button"
          aria-pressed={!proposed && (option.value === 'all' ? !show.length : show.includes(option.value))}
          aria-label={option.label + ' ' + option.count} onClick={() => toggle(option.value)}>
          {option.label} <span>{option.count}</span>
        </button>)}
        {proposals && proposalActions && <button type="button" aria-pressed={proposed}
          aria-label={'Proposed ' + pending} onClick={() => setProposed(!proposed)}>
          Proposed <span>{pending}</span>
        </button>}
      </div>
    </div>
    {notice && <p className="muted" role="status">{notice}</p>}
    {failed && <p role="alert">Couldn’t remember your settings. Try making your selection again.</p>}
    {proposed && proposals && proposalActions
      ? <ProposalList place={place} proposals={proposals} projects={projects} actions={proposalActions} />
      : visible.length ? <WorkTable place={place} stations={stations} rows={visible} areas={areas} settings={settings}
      area={picked?.id ?? null} selected={selected} owner={owner} /> :
      <p role="status" className="empty">
        {narrowed ? 'No work matches this filter.' : mine ? 'Nothing of yours here.' : 'No work here.'}{' '}
        {narrowed && <button type="button" className="text-action" onClick={clearFilter}>Clear filter</button>}{' '}
        {mine && <button type="button" className="text-action" onClick={() => change({ who: 'Everyone' })}>Show everyone’s work</button>}
      </p>}
    {cursor && (!show.length || show.includes('done')) && <button type="button" className="text-action older" disabled={loading} onClick={showOlder}>Show older</button>}
    {olderFailed && <p role="alert">Couldn’t load older work. Try again.</p>}
  </section>;
}
