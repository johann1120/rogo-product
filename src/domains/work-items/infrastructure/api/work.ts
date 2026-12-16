import {
  siteRelatedBodySchema, type SiteApi, type SiteAuthor, type SiteRequest, type SiteRequestKind,
  type SiteRequestSummary, type SiteStatus,
} from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Creator, Row, Summary, Work } from '../../core/ports/work';

type Place = { productId: string; projectId: string | null; projects: readonly { projectId: string }[] };
type MapStatus = (value: SiteStatus) => Summary['status'];

export const kinds: Record<SiteRequestKind, Summary['kind']> = { request: 'Request', bug: 'Bug', idea: 'Idea' };

function creator(author: SiteAuthor): Creator | null {
  if (author.id === 'unknown' || /^unknown-[a-f0-9]{16}$/.test(author.id)) return null;
  return { ...author, name: author.me ? 'You' : author.name };
}

function summaries(items: SiteRequestSummary[], mapStatus: MapStatus, seen = new Set<string>()): Summary[] {
  const result: Summary[] = [];
  for (const { id, number, kind, title, status } of items) {
    if (!status || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, number, kind: kinds[kind], title, status: mapStatus(status) });
  }
  return result;
}

export function apiWork(call: SiteApi['call'], place: Place, mapStatus: MapStatus): Work {
  const params = { productId: place.productId };
  const query = { project: place.projectId ?? undefined };
  const projects = new Set(place.projectId ? [place.projectId] : place.projects.map(item => item.projectId));

  function row(item: SiteRequest): Row {
    const projectId = item.projectIds.find(id => projects.has(id));
    if (!projectId) throw new SiteError('NOT_FOUND');
    return {
      id: item.id, number: item.number, kind: kinds[item.kind], title: item.title, status: mapStatus(item.status),
      creator: creator(item.createdBy), areas: item.areaIds, projectId, asked: item.createdAt,
      text: item.text, expected: item.expected,
    };
  }

  return {
    async list(before) {
      const { data } = await call('requests', { params, query: { ...query, done: before } });
      const olderDone = data.olderDone === null ? null : 'before:' + data.olderDone.replace(/^before:/, '');
      return { rows: data.requests.map(row), olderDone };
    },
    async request(id) {
      const { data } = await call('request', { params: { ...params, id }, query });
      return { ...row(data), notes: data.notes, files: data.files };
    },
    async similar(text, project) {
      if (!projects.has(project)) return [];
      const { data } = await call('similarRequests', { params, query: { project, text } });
      return summaries(data.similar, mapStatus);
    },
    async related(ids) {
      if (!ids.length) return {};
      const body = siteRelatedBodySchema.safeParse({ ids });
      if (!body.success) throw new SiteError('INVALID', undefined, undefined, undefined, body.error);
      const { data } = await call('relatedRequests', { params, query, body: body.data });
      return Object.fromEntries(data.related.map(item => {
        const seen = new Set([item.id]);
        const similar = summaries(item.similar, mapStatus, seen);
        const nearby = summaries(item.inFlight, mapStatus, seen);
        return [item.id, { similar, nearby }];
      }));
    },
  };
}
