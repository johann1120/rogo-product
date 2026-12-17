import { describe, expect, it } from 'vitest';
import type { Seen } from '@/domains/assistant/core/services/viewing';
import {
  channelName, geometryOf, parseMessage, placeWindow, receive, stale, windowFeatures, windowName, windowPath, windowSize, windowTiming,
} from '@/domains/assistant/core/services/window';

const request: Seen = { kind: 'request', id: 'RQ-1', label: 'Fit the rate' };
const area: Seen = { kind: 'area', id: 'cards', label: 'Cards' };

describe('names', () => {
  it('names the window, its channel and its route per place', () => {
    expect(windowName('visuals')).toBe('rogo-conversation-visuals');
    expect(channelName('visuals')).toBe('rogo-conversation-visuals');
    expect(windowPath('a b')).toBe('/a%20b/conversation');
  });
});

describe('parseMessage', () => {
  it('accepts every hint and the handshake from each side', () => {
    for (const type of ['heartbeat', 'gone', 'ping', 'focus', 'put-back']) {
      expect(parseMessage({ from: 'page', page: 'p1', type })).toEqual({ from: 'page', page: 'p1', type });
    }
    for (const type of ['hello', 'opened', 'closed', 'put-back']) {
      expect(parseMessage({ from: 'window', type })).toEqual({ from: 'window', type });
    }
    expect(parseMessage({ from: 'page', page: 'p1', type: 'viewing', seen: [request, area] }))
      .toEqual({ from: 'page', page: 'p1', type: 'viewing', seen: [request, area] });
    expect(parseMessage({ from: 'window', type: 'geometry', geometry: { width: 500.4, height: 700, left: -20, top: 10 } }))
      .toEqual({ from: 'window', type: 'geometry', geometry: { width: 500, height: 700, left: -20, top: 10 } });
  });

  it('drops fields it does not know', () => {
    expect(parseMessage({ from: 'page', page: 'p1', type: 'viewing', extra: 1, seen: [{ ...request, html: '<b>x</b>' }] }))
      .toEqual({ from: 'page', page: 'p1', type: 'viewing', seen: [request] });
    expect(parseMessage({ from: 'window', type: 'closed', seen: [request] })).toEqual({ from: 'window', type: 'closed' });
  });

  it.each([
    null, undefined, 'viewing', 42, [], {},
    { type: 'hello' },
    { from: 'other', type: 'hello' },
    { from: 'window', type: 'viewing' },
    { from: 'window', type: 'ping' },
    { from: 'page', type: 'ping' },
    { from: 'page', page: '', type: 'ping' },
    { from: 'page', page: 'x'.repeat(101), type: 'ping' },
    { from: 'page', page: 'p1', type: 'hello' },
    { from: 'page', page: 'p1', type: 'viewing' },
    { from: 'page', page: 'p1', type: 'viewing', seen: 'Request Fit the rate' },
    { from: 'page', page: 'p1', type: 'viewing', seen: [request, area, request, area] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [{ ...request, kind: 'script' }] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [{ ...request, id: 7 }] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [{ ...request, id: 'x'.repeat(101) }] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [{ ...request, label: '' }] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [{ ...request, label: 'x'.repeat(301) }] },
    { from: 'page', page: 'p1', type: 'viewing', seen: [null] },
    { from: 'window', type: 'geometry' },
    { from: 'window', type: 'geometry', geometry: { width: 0, height: 700, left: 0, top: 0 } },
    { from: 'window', type: 'geometry', geometry: { width: Number.NaN, height: 700, left: 0, top: 0 } },
    { from: 'window', type: 'geometry', geometry: { width: 500, height: 700, left: 1e9, top: 0 } },
    { from: 'window', type: 'geometry', geometry: { width: '500', height: 700, left: 0, top: 0 } },
  ])('refuses %j', data => {
    expect(parseMessage(data)).toBeNull();
  });
});

describe('what the window shows', () => {
  const viewing = (page: string, seen: Seen[] = [request]) => ({ from: 'page', page, type: 'viewing', seen } as const);

  it('takes the latest viewing, keeps it alive by heartbeat and clears it when its page goes', () => {
    let current = receive(null, viewing('p1'), 1000);
    expect(current).toEqual({ page: 'p1', seen: [request], heard: 1000 });
    current = receive(current, { from: 'page', page: 'p1', type: 'heartbeat' }, 5000);
    expect(current?.heard).toBe(5000);
    expect(receive(current, { from: 'page', page: 'p2', type: 'heartbeat' }, 9000)?.heard).toBe(5000);
    expect(receive(current, { from: 'page', page: 'p2', type: 'gone' }, 9000)).toBe(current);
    expect(receive(current, { from: 'page', page: 'p1', type: 'gone' }, 9000)).toBeNull();
    expect(receive(current, viewing('p2', [area]), 9000)).toEqual({ page: 'p2', seen: [area], heard: 9000 });
    expect(receive(null, { from: 'page', page: 'p1', type: 'heartbeat' }, 9000)).toBeNull();
    expect(receive(current, { from: 'page', page: 'p1', type: 'ping' }, 9000)).toBe(current);
  });

  it('clears the viewing when its page stops sending heartbeats', () => {
    const current = receive(null, viewing('p1'), 0);
    expect(stale(current, windowTiming.silence)).toBe(current);
    expect(stale(current, windowTiming.silence + 1)).toBeNull();
    expect(stale(null, 0)).toBeNull();
    expect(windowTiming.heartbeat * 2).toBeLessThan(windowTiming.silence);
  });
});

describe('geometry', () => {
  const screen = { availWidth: 1440, availHeight: 900, availLeft: 0, availTop: 25 };

  it('places a first window at the right edge in the default size', () => {
    expect(placeWindow(null, screen)).toEqual({ width: windowSize.width, height: windowSize.height, left: 1440 - windowSize.width, top: 25 });
  });

  it('keeps a remembered size and position on the screen', () => {
    expect(placeWindow({ width: 600, height: 700, left: 100, top: 80 }, screen)).toEqual({ width: 600, height: 700, left: 100, top: 80 });
    expect(placeWindow({ width: 3000, height: 3000, left: -500, top: -500 }, screen)).toEqual({ width: 1440, height: 900, left: 0, top: 25 });
    expect(placeWindow({ width: 100, height: 100, left: 5000, top: 5000 }, screen))
      .toEqual({ width: windowSize.minWidth, height: windowSize.minHeight, left: 1440 - windowSize.minWidth, top: 25 + 900 - windowSize.minHeight });
    expect(placeWindow({ width: 600, height: 700, left: 2000, top: 100 }, { ...screen, availLeft: 1440 }))
      .toEqual({ width: 600, height: 700, left: 2000, top: 100 });
  });

  it('fits a screen smaller than the minimum and a screen it cannot measure', () => {
    expect(placeWindow(null, { availWidth: 0, availHeight: 0 })).toEqual({ width: windowSize.minWidth, height: windowSize.minHeight, left: 0, top: 0 });
  });

  it('writes the features for a popup', () => {
    expect(windowFeatures({ width: 480, height: 760, left: 10, top: -5 })).toBe('popup,width=480,height=760,left=10,top=-5');
  });

  it('reads a measured geometry only when every value is a finite number in range', () => {
    expect(geometryOf({ width: 480, height: 760, left: 0, top: 0 })).toEqual({ width: 480, height: 760, left: 0, top: 0 });
    expect(geometryOf({ width: 480, height: 760, left: 0 })).toBeNull();
    expect(geometryOf(null)).toBeNull();
  });
});

describe('writing a command into the window', () => {
  it('carries only a known command word to the window', () => {
    expect(parseMessage({ from: 'page', page: 'p1', type: 'write', text: '/new ' })).toEqual({ from: 'page', page: 'p1', type: 'write', text: '/new ' });
    expect(parseMessage({ from: 'page', page: 'p1', type: 'write', text: '/new Steal the rate' })).toBeNull();
    expect(parseMessage({ from: 'page', page: 'p1', type: 'write', text: '<img>' })).toBeNull();
    expect(parseMessage({ from: 'page', page: 'p1', type: 'write' })).toBeNull();
  });
});
