import { SiteError } from '@/shared/primitives/errors';
import type { Person, Place, PlaceId } from './current-person';

export function placeKey({ productId }: PlaceId) {
  return productId;
}

export function placesFor(me: Person): Place[] {
  return me.places.flatMap(({ productId, name, role, can }) => role
    ? [{ productId, key: productId, customer: me.site.name, product: name, can }]
    : []);
}

export function selectPlace(me: Person, key?: string) {
  const places = placesFor(me);
  const selected = key === undefined
    ? places.find(p => me.lastPlace && p.key === placeKey(me.lastPlace)) ?? places[0]
    : places.find(p => p.key === key);
  if (!selected) throw new SiteError('NOT_FOUND');
  return selected;
}
