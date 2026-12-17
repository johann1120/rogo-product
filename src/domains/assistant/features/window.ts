'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Seen } from '../core/services/viewing';
import {
  channelName, geometryOf, parseMessage, placeWindow, receive, stale, windowFeatures, windowName, windowPath, windowTiming,
  type Geometry, type PageBody, type Received, type Screen, type WindowBody,
} from '../core/services/window';
import type { WindowControls } from './conversation/pane';

export const blockedNotice = 'Your browser blocked the window. Allow pop-ups for this site, or keep the conversation in the page.';

const nothing: Seen[] = [];

function openChannel(place: string) {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(channelName(place));
  } catch {
    return null;
  }
}

function screenOf(): Screen {
  const { availWidth, availHeight, availLeft, availTop } = window.screen as globalThis.Screen & { availLeft?: number; availTop?: number };
  return { availWidth, availHeight, availLeft, availTop };
}

function blank(child: Window) {
  try {
    return child.location.href === 'about:blank';
  } catch {
    return false;
  }
}

export function openConversationWindow(place: string, remembered: Geometry | null = null): Window | null {
  let child: Window | null;
  try {
    child = window.open('', windowName(place), windowFeatures(placeWindow(remembered, screenOf())));
  } catch {
    return null;
  }
  if (!child) return null;
  if (blank(child)) child.location.replace(windowPath(place));
  child.focus();
  return child;
}

export type PageWindow = {
  controls: WindowControls; share: (seen: Seen[]) => void; notice: string; dismiss: () => void; write: (text: string) => void;
};

export function usePageWindow(place: string, windowed: boolean, setWindowed: (windowed: boolean) => void,
  saved: Geometry | null = null, keep: (geometry: Geometry) => void = () => undefined): PageWindow {
  const [notice, setNotice] = useState('');
  const page = useRef('');
  const channel = useRef<BroadcastChannel | null>(null);
  const child = useRef<Window | null>(null);
  const seen = useRef<Seen[]>(nothing);
  const live = useRef(windowed);
  const set = useRef(setWindowed);
  const geometry = useRef(saved);
  const kept = useRef(keep);
  useEffect(() => {
    live.current = windowed;
    set.current = setWindowed;
    kept.current = keep;
  }, [windowed, setWindowed, keep]);

  const post = useCallback((body: PageBody) => {
    channel.current?.postMessage({ ...body, from: 'page', page: page.current });
  }, []);

  const mark = useCallback((next: boolean) => {
    live.current = next;
    set.current(next);
  }, []);

  useEffect(() => {
    if (!page.current) page.current = crypto.randomUUID();
    const bus = openChannel(place);
    channel.current = bus;
    if (!bus) return;
    const resend = () => {
      if (live.current) post({ type: 'viewing', seen: seen.current });
    };
    bus.onmessage = (event: MessageEvent) => {
      const message = parseMessage(event.data);
      if (!message || message.from !== 'window') return;
      if (message.type === 'geometry') {
        geometry.current = message.geometry;
        kept.current(message.geometry);
        return;
      }
      if (message.type === 'hello' || message.type === 'opened') {
        mark(true);
        post({ type: 'viewing', seen: seen.current });
        return;
      }
      child.current = null;
      mark(false);
    };
    const hide = () => post({ type: 'gone' });
    const show = () => {
      post({ type: 'ping' });
      resend();
    };
    const visible = () => {
      if (document.visibilityState === 'visible') resend();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visible);
    document.addEventListener('freeze', hide);
    document.addEventListener('resume', show);
    post({ type: 'ping' });
    return () => {
      post({ type: 'gone' });
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('freeze', hide);
      document.removeEventListener('resume', show);
      bus.close();
      channel.current = null;
    };
  }, [place, post, mark]);

  useEffect(() => {
    if (!windowed) return;
    const timer = setInterval(() => post({ type: 'heartbeat' }), windowTiming.heartbeat);
    return () => clearInterval(timer);
  }, [windowed, post]);

  const share = useCallback((next: Seen[]) => {
    if (JSON.stringify(next) === JSON.stringify(seen.current)) return;
    seen.current = next;
    if (live.current) post({ type: 'viewing', seen: next });
  }, [post]);

  const open = useCallback(() => {
    const opened = openConversationWindow(place, geometry.current);
    if (!opened) {
      setNotice(blockedNotice);
      return;
    }
    child.current = opened;
    setNotice('');
    mark(true);
  }, [place, mark]);

  const focus = useCallback(() => {
    const opened = child.current;
    if (!opened || opened.closed) {
      open();
      return;
    }
    opened.focus();
    post({ type: 'focus' });
  }, [open, post]);

  const putBack = useCallback(() => {
    post({ type: 'put-back' });
    const opened = child.current;
    child.current = null;
    if (opened && !opened.closed) opened.close();
    mark(false);
  }, [post, mark]);

  const write = useCallback((text: string) => {
    focus();
    post({ type: 'write', text });
  }, [focus, post]);

  const dismiss = useCallback(() => setNotice(''), []);
  const controls = useMemo(() => ({ open, focus, putBack }), [open, focus, putBack]);
  return useMemo(() => ({ controls, share, notice, dismiss, write }), [controls, share, notice, dismiss, write]);
}

function measure(): Geometry | null {
  return geometryOf({ width: window.outerWidth, height: window.outerHeight, left: window.screenX, top: window.screenY });
}

export function useWindowSide(place: string, back: string, write: (text: string) => void = () => undefined) {
  const [received, setReceived] = useState<Received>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const writer = useRef(write);
  useEffect(() => {
    writer.current = write;
  }, [write]);

  const post = useCallback((body: WindowBody) => {
    channel.current?.postMessage({ ...body, from: 'window' });
  }, []);

  useEffect(() => {
    const bus = openChannel(place);
    channel.current = bus;
    if (!bus) return;
    bus.onmessage = (event: MessageEvent) => {
      const message = parseMessage(event.data);
      if (!message || message.from !== 'page') return;
      if (message.type === 'ping') post({ type: 'opened' });
      else if (message.type === 'focus') window.focus();
      else if (message.type === 'put-back') window.close();
      else if (message.type === 'write') {
        window.focus();
        writer.current(message.text);
      }
      else setReceived(current => receive(current, message, Date.now()));
    };
    const remember = () => {
      const geometry = measure();
      if (geometry) post({ type: 'geometry', geometry });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resized = () => {
      clearTimeout(timer);
      timer = setTimeout(remember, 300);
    };
    const hide = () => {
      remember();
      post({ type: 'closed' });
    };
    const check = setInterval(() => setReceived(current => stale(current, Date.now())), windowTiming.check);
    window.addEventListener('resize', resized);
    window.addEventListener('pagehide', hide);
    post({ type: 'hello' });
    return () => {
      clearTimeout(timer);
      clearInterval(check);
      window.removeEventListener('resize', resized);
      window.removeEventListener('pagehide', hide);
      bus.close();
      channel.current = null;
    };
  }, [place, post]);

  const putBack = useCallback(() => {
    post({ type: 'put-back' });
    window.close();
    if (!window.closed) window.location.assign(back);
  }, [post, back]);

  return { seen: received?.seen ?? nothing, putBack };
}
