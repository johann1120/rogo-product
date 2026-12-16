import { SiteError } from '@/shared/primitives/errors';
import type { Person, Place, PlaceId } from './current-person';

export function placeKey({ productId, projectId }: PlaceId) {
  return projectId === null ? productId : productId + '~' + projectId;
}

export function placesFor(me: Person): Place[] {
  return me.places.flatMap(product => {
    const base = { productId: product.productId, customer: me.site.name, product: product.name };
    const places = product.role ? [{ ...base, projectId: null, projects: product.projects, can: product.can }] : [];
    return [...places, ...product.projects.map(project => ({
      ...base, product: product.name + ' / ' + project.name, projectId: project.projectId,
      projects: [project], can: project.can,
    }))].map(place => ({ ...place, key: placeKey(place) }));
  });
}

export function selectPlace(me: Person, key?: string) {
  const places = placesFor(me);
  const selected = key === undefined
    ? places.find(p => me.lastPlace && p.key === placeKey(me.lastPlace)) ?? places[0]
    : places.find(p => p.key === key);
  if (!selected) throw new SiteError('NOT_FOUND');
  return selected;
}
