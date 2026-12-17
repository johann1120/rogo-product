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
import { operations } from '@/shared/primitives/operations';
import { conversation } from './conversation';
import { sampleState, rememberedPlaces } from './sample-state';

export async function samplePlace(key?: string, identity = currentIdentity(rememberedPlaces())) {
  const me = await identity.current();
  const place = selectPlace(me, key);
  const person = me.person.id;
  const { product, assistantState, receipts, emit } = sampleState(place.productId);
  const once = operations(receipts, person, place.key);
  const events = product.events.forPlace(place.key, person, place.can.canTalkToAgent);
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
  const work = sampleWork(person, () => product.items.map(item => ({
    ...item, areas: item.areas.filter(validArea),
  })), progress.status, sampleNow);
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
  const assistant = conversation({
    state: assistantState, person, place, areas, once, find, changes,
    changed: (id, sequence) => emit({ type: 'conversation.event', id, sequence }, place.key, person),
  });
  const settings = cookieSettings(cookies, person, place.key, areas);
  const layout = cookieLayout(cookies, person);
  return { me, events, cursor, assistant, identity, place, work, areas, tree, settings, layout, progress, intake, writes, files, areaWrites: managed.writes };
}
