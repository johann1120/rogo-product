import { SiteError } from '@/shared/primitives/errors';
import type { Area } from '../../../areas/core/ports/areas';
import type { ListSettings } from '../ports/settings';
import { groupings } from './groups';
import { activeSelection } from './areas';

export function validateSettings(input: unknown, areas: Pick<Area, 'id'>[]): ListSettings {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID', 'Invalid settings');
  const { who, areas: chosen, grouping, view } = input as Partial<ListSettings>;
  if ((who !== 'Mine' && who !== 'Everyone') || (view !== 'Label' && view !== 'Line')
    || typeof grouping !== 'string' || !Object.hasOwn(groupings, grouping)
    || !Array.isArray(chosen) || !chosen.every(id => typeof id === 'string')) {
    throw new SiteError('INVALID', 'Invalid settings');
  }
  return { who, grouping, view, areas: activeSelection(chosen, areas) };
}
