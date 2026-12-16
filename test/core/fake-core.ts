import { WORK_LIST_DEFAULTS, type Me, type SiteLastPlace, type WorkListSettings } from '@/shared/core-api';
import type { Ids, Role } from '../contracts/fixture';
import { areaHandlers } from './fake-areas';
import { conversationHandlers } from './fake-conversations';
import { fakeFiles } from './fake-files';
import { eventFeed } from './fake-events';
import { requestHandlers } from './fake-requests';
import { refuse, transport, type Handlers } from './fake-wire';

const uuid = () => crypto.randomUUID();
const people = {
  requester: { id: uuid(), name: 'Maria Alvarez' },
  owner: { id: uuid(), name: 'Alex Chen' },
  viewer: { id: uuid(), name: 'Tom Okafor' },
};

function token(role: Role = 'requester') { return 'fake-' + role; }

function world(ids: Ids) {
  const feed = eventFeed();
  const files = fakeFiles();
  const remembered = new Map<Role, SiteLastPlace>();
  const settings = new Map<string, WorkListSettings>();
  let revoked = false;
  function identify(assertion: string | null) {
    const actor = (['requester', 'owner', 'viewer'] as const).find(role => token(role) === assertion);
    if (!actor) refuse('NOT_ALLOWED');
    const role: Role = actor === 'requester' && revoked ? 'viewer' : actor;
    return { actor, role };
  }

  const handlers: Handlers = {
    ...areaHandlers(ids, feed.publish),
    ...requestHandlers(ids, people, files, feed.publish),
    ...conversationHandlers(files, feed.publish),
    file: files.file,
    events: feed.events,
    me({ actor, role }): { data: Me } {
      const requester = role !== 'viewer';
      const can = {
        canCreate: requester, canAddNotes: requester, canAddFiles: requester, canAnswerQuestions: requester,
        canTalkToAgent: requester, canManageAreas: role === 'owner', canOrderWork: role === 'owner',
      };
      const access = { role: role === 'owner' ? 'product_owner' : role, can } as const;
      return { data: {
        person: people[actor], site: { name: 'Nexus', link: '/' }, otherSites: [],
        lastPlace: remembered.get(actor) ?? null,
        places: [{
          productId: ids.product, name: 'Visuals', ...access,
          projects: [
            { projectId: ids.project, name: 'Studio', ...access },
            { projectId: ids.otherProject, name: 'Mobile', ...access },
          ],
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

export function fakeCore() {
  const ids: Ids = {
    product: uuid(), project: uuid(), otherProject: uuid(), request: uuid(), waiting: uuid(),
    activeMatch: uuid(), pastMatch: uuid(), nearby: uuid(), root: uuid(), area: uuid(),
    destination: uuid(), missing: uuid(),
  };
  let state = world(ids);
  const fetch: typeof globalThis.fetch = (input, init) => state.fetch(input, init);
  return {
    ids, token, fetch,
    async reset() { state = world(ids); },
    async revoke() { state.revoke(); },
    async emit() { state.emit(); },
  };
}
