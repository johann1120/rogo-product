import {
  siteRelatedBodySchema, type SiteApi, type SiteAuthor, type SiteRequest, type SiteRequestKind,
  type SiteRequestSummary, type SiteStatus,
} from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Creator, Row, Summary, Work } from '../../core/ports/work';

type Place = { productId: string };
type MapStatus = (value: SiteStatus) => Summary['status'];

export const kinds: Record<Exclude<SiteRequestKind, 'idea'>, Summary['kind']> = { request: 'Request', bug: 'Bug' };

function creator(author: SiteAuthor): Creator | null {
  if (author.id === 'unknown' || /^unknown-[a-f0-9]{16}$/.test(author.id)) return null;
  return { ...author, name: author.me ? 'You' : author.name };
}

function summaries(items: SiteRequestSummary[], mapStatus: MapStatus, seen = new Set<string>()): Summary[] {
  const result: Summary[] = [];
  for (const { id, number, kind, title, status } of items) {
    if (kind === 'idea' || !status || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, number, kind: kinds[kind], title, status: mapStatus(status) });
  }
  return result;
}

export function apiWork(call: SiteApi['call'], place: Place, mapStatus: MapStatus): Work {
  const params = { productId: place.productId };
  const query = {};

  function row(item: SiteRequest): Row {
    if (item.kind === 'idea') throw new SiteError('NOT_FOUND');
    return {
      id: item.id, version: item.version, number: item.number, kind: kinds[item.kind], title: item.title, status: mapStatus(item.status),
      creator: creator(item.createdBy), areas: item.areaIds, asked: item.createdAt,
      projectIds: item.projectIds, functionalAreas: (item.components ?? []).map(({ projectId, key }) => ({ projectId, key })),
      text: item.text, expected: item.expected,
    };
  }

  return {
    async projectAreas() {
      const { data } = await call('components', { params, query });
      return data.projects.map(({ projectId, name, components }) => ({
        projectId, name, areas: components.map(({ key, label }) => ({ key, label })),
      }));
    },
    async list(before) {
      const { data } = await call('requests', { params, query: { ...query, done: before } });
      const olderDone = data.olderDone === null ? null : 'before:' + data.olderDone.replace(/^before:/, '');
      return { rows: data.requests.filter(item => item.kind !== 'idea').map(row), olderDone };
    },
    async request(id) {
      const { data } = await call('request', { params: { ...params, id }, query });
      return { ...row(data), notes: data.notes, files: data.files };
    },
    async similar(text) {
      const { data } = await call('similarRequests', { params, query: { text } });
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
