import { defaults } from '@clients/default/config';
import { selected } from '@customer/config';
import { NewRequest } from '@/domains/work-items/features/create/new-request';
import type { Place } from '@/platform/authentication/current-person';
import { registry } from '@/platform/customization/registry/site';
import { resolveExtensions } from '@/platform/customization/resolver/site';

const site = registry(defaults(NewRequest), selected);

export function extensions(place: Place) {
  return resolveExtensions(site, place);
}
