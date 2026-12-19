import { SiteError } from '@/shared/primitives/errors';
import type { Area } from '../../../areas/core/ports/areas';
import type { Bucket } from '../../../progress/core/ports/progress';
import { panelWidth, replyLengths, windowPlace, type ConversationSettings, type ListSettings, type Panel, type WindowPlace } from '../ports/settings';
import { activeSelection } from './areas';

export function validateSettings(input: unknown, areas: Pick<Area, 'id'>[]): ListSettings {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID', 'Invalid settings');
  const { who, areas: chosen, view, density = 'Comfortable', show = [] } = input as Partial<ListSettings>;
  if ((who !== 'Mine' && who !== 'Everyone') || (view !== 'Label' && view !== 'Line')
    || (density !== 'Comfortable' && density !== 'Condensed')
    || !Array.isArray(chosen) || !chosen.every(id => typeof id === 'string')
    || !Array.isArray(show) || !show.every(bucket => buckets.includes(bucket))) {
    throw new SiteError('INVALID', 'Invalid settings');
  }
  return { who, view, density, show: shownBuckets(show), areas: activeSelection(chosen, areas) };
}

export const buckets: Bucket[] = ['flight', 'open', 'done'];

export function shownBuckets(show: Bucket[]): Bucket[] {
  const kept = buckets.filter(bucket => show.includes(bucket));
  return kept.length === buckets.length ? [] : kept;
}

const placements = ['Panels', 'Bar', 'Full'];

function panel(input: unknown): Panel {
  const { open, width } = (input ?? {}) as Partial<Panel>;
  if (typeof open !== 'boolean' || !Number.isInteger(width) || width! < panelWidth.min || width! > panelWidth.max) {
    throw new SiteError('INVALID', 'Invalid settings');
  }
  return { open, width: width! };
}

function whole(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new SiteError('INVALID', 'Invalid settings');
  return value;
}

function windowOf(input: unknown): WindowPlace {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID', 'Invalid settings');
  const { width, height, left, top } = input as Partial<WindowPlace>;
  const { minSide, maxSide, maxEdge } = windowPlace;
  return {
    width: whole(width, minSide, maxSide), height: whole(height, minSide, maxSide),
    left: whole(left, -maxEdge, maxEdge), top: whole(top, -maxEdge, maxEdge),
  };
}

export function validateLayout(input: unknown): ConversationSettings {
  if (!input || typeof input !== 'object') throw new SiteError('INVALID', 'Invalid settings');
  const { placement, panels, window, reply } = input as Partial<ConversationSettings>;
  if (typeof placement !== 'string' || !placements.includes(placement) || !panels || typeof panels !== 'object') {
    throw new SiteError('INVALID', 'Invalid settings');
  }
  if (reply !== undefined && !replyLengths.includes(reply)) throw new SiteError('INVALID', 'Invalid settings');
  return {
    placement, panels: { nav: panel(panels.nav), dock: panel(panels.dock) },
    ...(window !== undefined && { window: windowOf(window) }), ...(reply !== undefined && { reply }),
  };
}
