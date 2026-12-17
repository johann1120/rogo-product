import type { Subject } from '../core/ports/assistant';
import { SiteError } from '@/shared/primitives/errors';
import { comparison } from './comparison';
import type { Suggestion } from './script';

type Area = { id: string; name: string };
type Place = { productId: string; product: string };
type Find = (id: string) => { title: string; areas: string[] } | undefined;

export function sampleSubjects(place: Place, areas: Area[], find: Find) {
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
  function prepare(proposal: Suggestion) {
    const { title, text, kind } = proposal;
    return { draft: { title, text, kind, areas: proposal.areas.map(area => area.id) },
      files: proposal.files.map(name => ({ name, contentType: 'image/svg+xml',
        data: new TextEncoder().encode(comparison(name === 'before.svg' ? 'before' : 'after')) })) };
  }
  return { describe, prepare };
}
