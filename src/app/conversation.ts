import type { Area } from '@/domains/areas/core/ports/areas';
import type { Place } from '@/platform/authentication/current-person';
import type { Subject } from '@/domains/assistant/core/ports/assistant';
import { sampleAssistant, type createAssistantState } from '@/domains/assistant/infrastructure/sample';
import { comparison } from '@/domains/assistant/infrastructure/comparison';
import type { RecordItem } from '@/domains/work-items/infrastructure/sample';
import type { sampleWrites } from '@/domains/work-items/infrastructure/writes';
import type { Once } from '@/shared/primitives/operations';
import { SiteError } from '@/shared/primitives/errors';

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
  const summarize = ({ id, name }: Area) => ({ id, name });
  const cards = areas.find(area => area.id === 'cards');
  const fallback = cards ? [summarize(cards)] : [];
  const descriptions = {
    product: (id: string) => {
      if (id !== place.productId) throw new SiteError('NOT_FOUND');
      return { title: place.product, areas: fallback };
    },
    area: (id: string) => {
      const area = areas.find(item => item.id === id);
      if (!area) throw new SiteError('NOT_FOUND');
      return { title: area.name, areas: [summarize(area)] };
    },
    request: (id: string) => {
      const item = find(id);
      if (!item) throw new SiteError('NOT_FOUND');
      return { title: item.title, areas: areas.filter(area => item.areas.includes(area.id)).map(summarize) };
    },
  };
  function describe(subject: Subject) {
    return descriptions[subject.kind](subject.id);
  }
  return sampleAssistant({
    state, person, place: place.key, allowed: place.can.canTalkToAgent, once, describe, changed,
    create(proposal, subject) {
      const projectId = subject.kind === 'request' ? find(subject.id)?.projectId : place.projects[0]?.projectId;
      if (!projectId) throw new SiteError('INVALID');
      const { title, text, kind } = proposal;
      return changes.insert({ title, text, kind, projectId, areas: proposal.areas.map(area => area.id) },
        proposal.files.map(name => ({ name, contentType: 'image/svg+xml',
          data: new TextEncoder().encode(comparison(name === 'before.svg' ? 'before' : 'after')) })));
    },
    remove: changes.remove,
  });
}
