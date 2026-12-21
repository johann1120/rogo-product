import { z } from 'zod';
import { SITE_API_PREFIX, SITE_STREAM_CONTENT_TYPE, SITE_ROUTES, siteErrorSchema, type SiteErrorCode, type SiteRoute, type SiteRouteName, type SiteReason } from '@/shared/core-api';
import type { Ids, Role } from '../contracts/fixture';

type Input<N extends SiteRouteName, K extends 'body' | 'query'> =
  (typeof SITE_ROUTES)[N] extends Record<K, z.ZodType<infer T>> ? T : undefined;
export type Scope = {
  actor: Role;
  role: Role;
  project?: string;
  id: string;
  pid: string;
  fileId: string;
  signal: AbortSignal;
};
export type Handlers = {
  [N in SiteRouteName]?: (scope: Scope & {
    query: Input<N, 'query'>;
    body: N extends 'addFile' | 'uploadConversationFile' ? Uint8Array<ArrayBuffer> : Input<N, 'body'>;
  }) => unknown;
};

class Refusal extends Error {
  constructor(readonly code: SiteErrorCode, readonly reason?: SiteReason, message?: string) { super(message ?? code); }
}

export function refuse(code: SiteErrorCode, reason?: SiteReason, message?: string): never {
  throw new Refusal(code, reason, message);
}

const routes = (Object.keys(SITE_ROUTES) as SiteRouteName[]).map(name => {
  const route: SiteRoute = SITE_ROUTES[name];
  const path = route.path.replace(/:(\w+)/g, '(?<$1>[^/]+)');
  return { name, route, regexp: new RegExp('^' + SITE_API_PREFIX + path + '$') };
}).sort((a, b) => b.route.path.length - a.route.path.length);

function parse(schema: z.ZodType, input: unknown) {
  const result = (schema instanceof z.ZodObject ? schema.strict() : schema).safeParse(input);
  if (!result.success) refuse('INVALID');
  return result.data;
}

async function bodyOf(name: SiteRouteName, route: SiteRoute, request: Request) {
  const type = request.headers.get('content-type');
  if (name === 'addFile' || name === 'uploadConversationFile') {
    if (type !== 'application/octet-stream' || !request.body) refuse('INVALID');
    return new Uint8Array(await request.arrayBuffer());
  }
  if (!route.body) {
    if (request.body) refuse('INVALID');
    return;
  }
  if (type !== 'application/json') refuse('INVALID');
  return parse(route.body, await request.json().catch(() => refuse('INVALID')));
}

const created = new Set<SiteRouteName>(['createRequest', 'createArea', 'addNote', 'addFile', 'openConversation', 'uploadConversationFile']);
const accepted = new Set<SiteRouteName>(['sendConversationMessage', 'answerConversation', 'stopConversation']);

export function checkedReply(name: SiteRouteName, value: unknown): Response {
  if (name === 'file' || name === 'threadFile') {
    if (!(value instanceof Response) || !value.body || !value.headers.has('content-type')
      || !value.headers.has('content-disposition') || !(Number(value.headers.get('content-length')) > 0)) {
      throw new Error('Invalid binary reply');
    }
    return value;
  }
  if (name === 'events' && value instanceof Response) {
    if (!value.body || value.headers.get('content-type') !== SITE_STREAM_CONTENT_TYPE) throw new Error('Invalid stream reply');
    return value;
  }
  const schema = SITE_ROUTES[name].reply;
  if (!schema) {
    if (value !== undefined) throw new Error('Unexpected reply body');
    return new Response(null, { status: 204 });
  }
  return Response.json(schema.parse(value), { status: created.has(name) ? 201 : accepted.has(name) ? 202 : 200 });
}

export function transport(ids: Ids, identify: (token: string | null) => { actor: Role; role: Role }, handlers: Handlers): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const match = routes.find(({ route, regexp }) => route.method === request.method && regexp.test(url.pathname));
    if (!match) throw new Error('Unknown Core route: ' + request.method + ' ' + url.pathname);
    const { route, name, regexp } = match;
    const handle = handlers[name] as ((input: unknown) => unknown) | undefined;
    if (!handle) throw new Error('Unimplemented Core route: ' + name);
    const params = regexp.exec(url.pathname)?.groups ?? {};
    try {
      const person = identify(request.headers.get('cf-access-jwt-assertion'));
      const raw = Object.fromEntries(url.searchParams);
      if (url.searchParams.size !== Object.keys(raw).length) refuse('INVALID');
      const query = parse(route.query ?? z.object({}), raw);
      const project = raw.project;
      if (params.productId && params.productId !== ids.product) refuse('NOT_FOUND');
      if (project !== undefined && ![ids.project, ids.otherProject].includes(project)) refuse('NOT_FOUND');
      if (name === 'conversationEvents' && person.role === 'viewer') refuse('NOT_FOUND');
      if (name === 'questions' && person.role === 'viewer') refuse('NOT_ALLOWED');
      if (route.method !== 'GET' && route.path.includes('/areas') && person.role !== 'owner') refuse('NOT_ALLOWED');
      if (route.method === 'POST' && person.role === 'viewer' && name !== 'relatedRequests') refuse('NOT_ALLOWED');
      const body = await bodyOf(name, route, request);
      return checkedReply(name, await handle({ ...person, project, ...params, signal: request.signal, query, body }));
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      const status = { INVALID: 400, NOT_ALLOWED: 403, NOT_FOUND: 404, LIMIT_REACHED: 429, UNAVAILABLE: 503 };
      const { code, reason, message } = error;
      return Response.json(siteErrorSchema.parse({ error: { code, reason, message } }), { status: status[code] });
    }
  };
}

export function receipts() {
  const saved = new Map<string, { payload: string; answer: unknown }>();
  return (actor: Role, operation: string, body: { opId: string }, apply: () => unknown) => {
    const key = [actor, operation, body.opId].join(':');
    const payload = JSON.stringify(body);
    const prior = saved.get(key);
    if (prior) {
      if (payload !== prior.payload) refuse('INVALID', 'operation_reused');
      return prior.answer;
    }
    const answer = apply();
    saved.set(key, { payload, answer: structuredClone(answer) });
    return answer;
  };
}
