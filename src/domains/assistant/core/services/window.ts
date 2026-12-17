import { isId } from '@/shared/primitives/answers';
import { maxViewing } from './conversation';
import type { Seen } from './viewing';

export type Geometry = { width: number; height: number; left: number; top: number };
export type Screen = { availWidth: number; availHeight: number; availLeft?: number; availTop?: number };

export type PageBody =
  | { type: 'viewing'; seen: Seen[] }
  | { type: 'heartbeat' }
  | { type: 'gone' }
  | { type: 'ping' }
  | { type: 'focus' }
  | { type: 'put-back' }
  | { type: 'write'; text: string };

export type WindowBody =
  | { type: 'hello' }
  | { type: 'opened' }
  | { type: 'closed' }
  | { type: 'put-back' }
  | { type: 'geometry'; geometry: Geometry };

export type PageMessage = { from: 'page'; page: string } & PageBody;
export type WindowMessage = { from: 'window' } & WindowBody;

export type ChannelMessage = PageMessage | WindowMessage;

export type Received = { page: string; seen: Seen[]; heard: number } | null;

export const windowTiming = { heartbeat: 15_000, silence: 70_000, check: 5_000 };
export const windowSize = { width: 480, height: 760, minWidth: 360, minHeight: 420 };

const pageTypes = new Set(['viewing', 'heartbeat', 'gone', 'ping', 'focus', 'put-back', 'write']);
const writable = /^\/(new|find|status|area|edit) $/;
const windowTypes = new Set(['hello', 'opened', 'closed', 'put-back', 'geometry']);
const maxLabel = 300;
const maxPosition = 100_000;

export function windowName(place: string) {
  return 'rogo-conversation-' + place;
}

export function channelName(place: string) {
  return 'rogo-conversation-' + place;
}

export function windowPath(place: string) {
  return '/' + encodeURIComponent(place) + '/conversation';
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function seenOf(value: unknown): Seen[] | null {
  if (!Array.isArray(value) || value.length > maxViewing) return null;
  const seen: Seen[] = [];
  for (const entry of value) {
    const item = record(entry);
    if (!item) return null;
    const { kind, id, label } = item;
    if ((kind !== 'area' && kind !== 'request') || !isId(id, 100) || !isId(label, maxLabel)) return null;
    seen.push({ kind, id, label });
  }
  return seen;
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function geometryOf(value: unknown): Geometry | null {
  const item = record(value);
  if (!item) return null;
  const { width, height, left, top } = item;
  if (!finite(width, 1, maxPosition) || !finite(height, 1, maxPosition)) return null;
  if (!finite(left, -maxPosition, maxPosition) || !finite(top, -maxPosition, maxPosition)) return null;
  return { width: Math.round(width), height: Math.round(height), left: Math.round(left), top: Math.round(top) };
}

export function parseMessage(data: unknown): ChannelMessage | null {
  const message = record(data);
  if (!message || typeof message.type !== 'string') return null;
  const { type } = message;
  if (message.from === 'page') {
    if (!pageTypes.has(type) || !isId(message.page, 100)) return null;
    const page = message.page;
    if (type === 'viewing') {
      const seen = seenOf(message.seen);
      return seen ? { from: 'page', page, type, seen } : null;
    }
    if (type === 'write') {
      return typeof message.text === 'string' && writable.test(message.text) ? { from: 'page', page, type, text: message.text } : null;
    }
    return { from: 'page', page, type } as PageMessage;
  }
  if (message.from === 'window') {
    if (!windowTypes.has(type)) return null;
    if (type === 'geometry') {
      const geometry = geometryOf(message.geometry);
      return geometry ? { from: 'window', type, geometry } : null;
    }
    return { from: 'window', type } as WindowMessage;
  }
  return null;
}

export function receive(current: Received, message: PageMessage, now: number): Received {
  if (message.type === 'viewing') return { page: message.page, seen: message.seen, heard: now };
  if (!current || current.page !== message.page) return current;
  if (message.type === 'heartbeat') return { ...current, heard: now };
  if (message.type === 'gone') return null;
  return current;
}

export function stale(current: Received, now: number): Received {
  return current && now - current.heard > windowTiming.silence ? null : current;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function placeWindow(saved: Geometry | null, screen: Screen): Geometry {
  const originLeft = screen.availLeft ?? 0;
  const originTop = screen.availTop ?? 0;
  const roomWidth = Math.max(windowSize.minWidth, screen.availWidth);
  const roomHeight = Math.max(windowSize.minHeight, screen.availHeight);
  const width = clamp(saved?.width ?? windowSize.width, windowSize.minWidth, roomWidth);
  const height = clamp(saved?.height ?? windowSize.height, windowSize.minHeight, roomHeight);
  const left = clamp(saved?.left ?? originLeft + roomWidth - width, originLeft, originLeft + roomWidth - width);
  const top = clamp(saved?.top ?? originTop, originTop, originTop + roomHeight - height);
  return { width, height, left, top };
}

export function windowFeatures({ width, height, left, top }: Geometry) {
  return ['popup', 'width=' + width, 'height=' + height, 'left=' + left, 'top=' + top].join(',');
}
