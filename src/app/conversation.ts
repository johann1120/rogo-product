import type { Area } from '@/domains/areas/core/ports/areas';
import type { Place } from '@/platform/authentication/current-person';
import { sampleAssistant, type createAssistantState } from '@/domains/assistant/infrastructure/sample';
import { sampleSubjects } from '@/domains/assistant/infrastructure/subjects';
import type { RecordItem } from '@/domains/work-items/infrastructure/sample';
import type { sampleWrites } from '@/domains/work-items/infrastructure/writes';
import type { Once } from '@/shared/primitives/operations';

type Options = {
  state: ReturnType<typeof createAssistantState>;
  person: string;
  place: Place;
  areas: Area[];
  once: Once;
  find: (id: string) => RecordItem | undefined;
  changes: Pick<ReturnType<typeof sampleWrites>, 'insert' | 'remove'>;
  changed: (id: string, sequence: number) => void;
};

export function conversation({ state, person, place, areas, once, find, changes, changed }: Options) {
  const { describe, prepare } = sampleSubjects(place, areas, find);
  return sampleAssistant({
    state, person, place: place.key, productId: place.productId, allowed: place.can.canTalkToAgent, once, describe, changed,
    areas: areas.map(({ id, name }) => ({ id, name })),
    create(proposal) {
      const { draft, files } = prepare(proposal);
      return changes.insert(draft, files, proposal.parts);
    },
    remove: changes.remove,
  });
}
