import type { EventPage } from './port';

export type Transport = {
  poll: (url: string, signal: AbortSignal) => Promise<EventPage>;
  stream?: (url: string, receive: (page: EventPage) => void, offline: () => void) => () => void;
};

export function browserTransport(): Transport {
  return {
    async poll(url, signal) {
      const response = await fetch(url, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Events unavailable');
      return response.json();
    },
    stream: typeof EventSource === 'undefined' ? undefined : (url, receive, offline) => {
      const source = new EventSource(url);
      source.onmessage = event => receive(JSON.parse(event.data));
      source.onerror = () => { source.close(); offline(); };
      return () => source.close();
    },
  };
}

export function follow(place: string, initial: string, transport: Transport, notify: (page: EventPage) => void) {
  const abort = new AbortController();
  let cursor = initial;
  let reconnect = false;
  let timer: ReturnType<typeof setTimeout>;
  let close: (() => void) | undefined;
  const url = () => '/' + encodeURIComponent(place) + '/events?after=' + encodeURIComponent(cursor);
  function receive(page: EventPage) {
    if (abort.signal.aborted || (!reconnect && !page.reread && page.cursor === cursor)) return;
    const reread = reconnect || page.reread;
    reconnect = false;
    cursor = page.cursor;
    if (reread || page.events.length) notify({ ...page, reread });
  }
  function offline() {
    if (abort.signal.aborted) return;
    reconnect = true;
    timer = setTimeout(poll, 1000);
  }
  async function poll() {
    try {
      receive(await transport.poll(url(), abort.signal));
      if (!abort.signal.aborted) timer = setTimeout(connect, 1500);
    } catch {
      offline();
    }
  }
  function connect() {
    if (transport.stream) close = transport.stream(url(), receive, offline);
    else void poll();
  }
  connect();
  return () => {
    abort.abort();
    clearTimeout(timer);
    close?.();
  };
}

export function classifyEvents(page: EventPage) {
  const sequences: Record<string, number> = {};
  let reload = page.reread;
  for (const event of page.events) {
    if (event.type === 'conversation.event') sequences[event.id] = event.sequence;
    else reload = true;
  }
  const signal = page.reread || Object.keys(sequences).length ? { sequences, reread: page.reread } : undefined;
  return { reload, signal };
}
