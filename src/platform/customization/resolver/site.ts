import type { Registry } from '../registry/site';
import type { Place } from '../../authentication/current-person';

function lookup<T>(entries: Record<string, T> | undefined, key: string) {
  return entries && Object.hasOwn(entries, key) ? entries[key] : undefined;
}

export function resolveExtensions({ defaults, selected }: Registry, place: Place, project?: string) {
  if (!selected || selected.customer !== place.customer) return { ...defaults };
  const product = lookup(selected.products, place.product);
  const levels = [selected.client, selected.settings, product?.settings,
    project === undefined ? undefined : lookup(product?.projects, project)];
  const result = { ...defaults };
  for (const level of levels) {
    if (!level) continue;
    for (const [key, value] of Object.entries(level)) {
      if (value !== undefined && Object.hasOwn(defaults, key)) Object.assign(result, { [key]: value });
    }
  }
  return result;
}
