import { activeAreas } from '@/domains/areas/core/services/tree';
import { cookies } from 'next/headers';
import { currentIdentity } from '@/platform/authentication/sample';
import { selectPlace } from '@/platform/authentication/places';
import { proposedHistory, sampleProgress } from '@/domains/progress/infrastructure/sample';
import { sampleNow } from '@/domains/progress/infrastructure/history';
import { managedAreas } from '@/domains/areas/infrastructure/sample';
import { sampleIntake } from '@/domains/intake/infrastructure/sample';
import { sampleWork, type RecordItem } from '@/domains/work-items/infrastructure/sample';
import { sampleWrites } from '@/domains/work-items/infrastructure/writes';
import { cookieLayout, cookieSettings } from '@/domains/work-items/infrastructure/cookie-settings';
import { sampleControls, samplePolicies } from '@/domains/work-items/infrastructure/controls';
import { sampleProposals } from '@/domains/work-items/infrastructure/proposals';
import { sampleProjects } from '@/domains/work-items/infrastructure/projects';
import type { History } from '@/domains/progress/infrastructure/history';
import type { Status } from '@/domains/progress/core/ports/progress';
import { operations } from '@/shared/primitives/operations';
import { SiteError } from '@/shared/primitives/errors';
import { conversation, ownerCards } from './conversation';
import { sampleState, rememberedPlaces } from './sample-state';

export async function samplePlace(key?: string, identity = currentIdentity(rememberedPlaces())) {
  const me = await identity.current();
  const place = selectPlace(me, key);
  const person = me.person.id;
  const { product, assistantState, receipts, emit } = sampleState(place.productId);
  const once = operations(receipts, person, place.key);
  const events = product.events.forPlace(place.key, person, place.can.canTalkToAgent, place.can.canControlWork);
  const cursor = product.events.position();
  const find = (id: string) => product.items.find(item => item.id === id);
  const changed = (item: RecordItem) => emit({ type: 'request.changed', id: item.id });
  const intake = sampleIntake(product.intake, place.can.canAnswerQuestions, id => !!find(id), once, id => changed(find(id)!));
  const progress = sampleProgress(person, id => {
    const entry = find(id) && product.history.get(id);
    if (!entry || Array.isArray(entry)) return entry;
    const question = intake.waiting(id);
    if (!question) return entry;
    return { ...entry, summary: place.can.canAnswerQuestions ? question : 'Waiting for an answer.', wait: { personId: place.can.canAnswerQuestions ? person : '', question } };
  });
  const managed = managedAreas(product.areas, place.can.canManageAreas, once, () => emit({ type: 'areas.changed' }));
  const tree = await managed.read.tree();
  const areas = activeAreas(tree);
  const validArea = (id: string) => areas.some(area => area.id === id);
  const today = () => new Date().toISOString().slice(0, 10);
  const { held } = product.controls;
  function status(id: string): Status {
    const value = progress.status(id);
    const hold = held.get(id);
    if (hold && value.bucket !== 'done') {
      return { ...value, label: 'On hold', held: true, waitingOn: null, summary: 'On hold by ' + hold.by + '.', changed: hold.at };
    }
    if (value.bucket !== 'open' || intake.waiting(id)) return value;
    return { ...value, start: product.controls.policy.start === 'auto' ? 'itself' : 'you' };
  }
  function update(id: string, change: (entry: History) => History) {
    const entry = product.history.get(id);
    if (!entry) throw new SiteError('NOT_FOUND');
    product.history.set(id, Array.isArray(entry) ? entry.map(change) : change(entry));
  }
  const work = sampleWork(person, () => product.items.map(item => ({
    ...item, areas: item.areas.filter(validArea),
  })), status, sampleNow);
  const changes = sampleWrites({
    editable: id => progress.status(id).bucket === 'open',
    person: me.person, can: place.can, validArea, items: product.items, files: product.files,
    number: () => product.nextNumber++, once, changed,
    removed(item) {
      product.history.delete(item.id);
      changed(item);
    },
    created(item, parts) {
      product.history.set(item.id, parts?.length ? proposedHistory(parts, item.asked) : { changed: item.asked, summary: 'Not started' });
      emit({ type: 'request.created', id: item.id });
    },
  });
  const { writes, files } = changes;
  const allowed = place.can.canControlWork;
  const controlChanged = (id: string) => emit({ type: 'work_proposal.changed', id }, place.key, undefined, true);
  const controls = sampleControls({
    state: product.controls, allowed, person: me.person, once, now: () => new Date().toISOString(),
    status: id => {
      if (!find(id)) throw new SiteError('NOT_FOUND');
      return progress.status(id);
    },
    question: id => !!intake.waiting(id),
    facts: id => product.history.get(id),
    preview: id => 'https://preview.example/' + (find(id)?.number ?? id),
    changed: id => changed(find(id)!),
    effects: {
      start: id => update(id, entry => ({
        ...entry, started: entry.started ?? today(), at: 'triage', label: 'Design', changed: today(), summary: 'Work has started.',
      })),
      cancel: id => update(id, entry => ({ ...entry, canceled: true, started: entry.started ?? today(), at: 'done', changed: today(), summary: 'This request was canceled.' })),
      release: id => update(id, entry => ({ ...entry, at: 'done', label: undefined, completed: today(), changed: today(), summary: 'The work is complete.' })),
    },
  });
  const policies = samplePolicies(product.controls, allowed, once);
  const proposals = sampleProposals({
    records: product.proposals, allowed, once, projects: sampleProjects.map(project => project.projectId),
    now: () => new Date().toISOString(), changed: controlChanged,
    file(record, projectId) {
      const kind = record.kind === 'Bug' ? 'Bug' : 'Request';
      const detail = record.summary ?? record.title;
      const id = changes.insert({ kind, title: record.title, text: detail, areas: [], ...(kind === 'Bug' && { expected: detail }) }, []);
      const item = find(id)!;
      item.projectIds = [projectId];
      return { id, number: item.number ?? id };
    },
  });
  const owner = ownerCards({ allowed, title: id => find(id)?.title, controls, proposals });
  const assistant = conversation({
    state: assistantState, person, place, areas, once, find, changes, owner,
    changed: (id, sequence) => emit({ type: 'conversation.event', id, sequence }, place.key, person),
  });
  const settings = cookieSettings(cookies, person, place.key, areas);
  const layout = cookieLayout(cookies, person);
  return {
    me, events, cursor, assistant, identity, place, work, areas, tree, settings, layout, progress, intake, writes, files,
    areaWrites: managed.writes, controls, policies, proposals,
  };
}
