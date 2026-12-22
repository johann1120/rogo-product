import {
  SITE_CONVERSATION_DEFAULTS, WORK_LIST_DEFAULTS, type Me, type SiteConversationSettings, type SiteLastPlace,
  type SiteRequestDetail, type WorkListSettings,
} from '@/shared/core-api';
import type { Ids, Role } from '../contracts/fixture';
import { areaHandlers } from './fake-areas';
import { conversationHandlers } from './fake-conversations';
import { fakeFiles } from './fake-files';
import { eventFeed } from './fake-events';
import { requestHandlers } from './fake-requests';
import { controlHandlers } from './fake-controls';
import { status } from './fake-progress';
import { refuse, transport, type Handlers } from './fake-wire';

const uuid = () => crypto.randomUUID();
const people = {
  requester: { id: uuid(), name: 'Maria Alvarez' },
  owner: { id: uuid(), name: 'Alex Chen' },
  viewer: { id: uuid(), name: 'Tom Okafor' },
};

function token(role: Role = 'requester') { return 'fake-' + role; }

function world(ids: Ids, enforced: boolean, review: string) {
  const feed = eventFeed();
  const requests = new Map<string, SiteRequestDetail>();
  const files = fakeFiles();
  const remembered = new Map<Role, SiteLastPlace>();
  const settings = new Map<string, WorkListSettings>();
  const layouts = new Map<Role, SiteConversationSettings>();
  let revoked = false;
  function identify(assertion: string | null) {
    const actor = (['requester', 'owner', 'viewer'] as const).find(role => token(role) === assertion);
    if (!actor) refuse('NOT_ALLOWED');
    const role: Role = actor === 'requester' && revoked ? 'viewer' : actor;
    return { actor, role };
  }

  const controls = controlHandlers(ids, requests, feed.publish, ({ actor }, item, projectId) => {
    const at = new Date().toISOString();
    const made: SiteRequestDetail = {
      id: crypto.randomUUID(), title: item.title, kind: item.kind === 'bug' ? 'bug' : 'request', text: item.summary ?? item.title,
      number: 'RQ-' + (150 + requests.size), version: '1', projectIds: [projectId], areaIds: [],
      createdBy: { ...people[actor], me: false }, status: status(null, at), createdAt: at, updatedAt: at, doneAt: null, files: [], notes: [],
    };
    requests.set(made.id, made);
    feed.publish({ type: 'request.created', id: made.id }, projectId);
    return made;
  });
  const handlers: Handlers = {
    ...areaHandlers(ids, feed.publish, enforced),
    ...requestHandlers(ids, people, files, feed.publish, requests, { review, decorate: controls.decorate }),
    ...controls.handlers,
    ...conversationHandlers(files, feed.publish, ({ kind, id }) => {
      if (kind === 'area') return [ids.root, ids.area, ids.destination].includes(id) ? 'Area ' + id : undefined;
      if ([ids.request, ids.waiting, ids.multipart].includes(id)) return 'Request ' + id;
      const made = requests.get(id);
      return made ? 'Request ' + made.title : undefined;
    }),
    file: files.file,
    events: feed.events,
    me({ actor, role }): { data: Me } {
      const requester = role !== 'viewer';
      const can = {
        canCreate: requester, canAddNotes: requester, canAddFiles: requester, canAnswerQuestions: requester,
        canTalkToAgent: requester, canManageAreas: role === 'owner', canOrderWork: role === 'owner',
        canControlWork: role === 'owner',
      };
      const access = { role: role === 'owner' ? 'product_owner' : role, can } as const;
      return { data: {
        person: people[actor], site: { name: 'Nexus', link: '/' }, otherSites: [],
        lastPlace: remembered.get(actor) ?? null,
        places: [{
          productId: ids.product, name: 'Visuals', ...access,
          projects: [],
        }],
      } };
    },
    rememberPlace({ actor, body }) {
      if (body.productId !== ids.product || (body.projectId !== null && ![ids.project, ids.otherProject].includes(body.projectId))) {
        refuse('NOT_FOUND');
      }
      remembered.set(actor, body);
    },
    workListSettings({ actor, project }) {
      return { data: settings.get(actor + ':' + project) ?? WORK_LIST_DEFAULTS };
    },
    conversationSettings({ actor }) {
      return { data: layouts.get(actor) ?? SITE_CONVERSATION_DEFAULTS };
    },
    saveConversationSettings({ actor, body }) {
      layouts.set(actor, body);
      return { data: body };
    },
    saveWorkListSettings({ actor, project, body }) {
      settings.set(actor + ':' + project, body);
      return { data: body };
    },
  };
  return {
    fetch: transport(ids, identify, handlers),
    revoke() { revoked = true; },
    emit() { feed.publish({ type: 'request.changed', id: ids.request }, ids.project); },
  };
}

export function fakeCore(enforced = false) {
  const ids: Ids = {
    product: uuid(), multipart: uuid(), project: uuid(), otherProject: uuid(), request: uuid(), waiting: uuid(),
    activeMatch: uuid(), pastMatch: uuid(), nearby: uuid(), root: uuid(), area: uuid(),
    destination: uuid(), missing: uuid(), reviewed: '',
  };
  ids.reviewed = ids.waiting;
  const cases = { built: ids.activeMatch, review: uuid() };
  let state = world(ids, enforced, cases.review);
  const fetch: typeof globalThis.fetch = (input, init) => state.fetch(input, init);
  return {
    ids, token, fetch,
    cases,
    async reset() { state = world(ids, enforced, cases.review); },
    async revoke() { state.revoke(); },
    async emit() { state.emit(); },
  };
}
