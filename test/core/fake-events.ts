import {
  SITE_STREAM_CONTENT_TYPE, siteEventSchema, siteStreamFrameSchema, siteStreamLine,
  type SiteEvent, type SiteStreamFrame,
} from '@/shared/core-api';
import type { Role } from '../contracts/fixture';
import type { Handlers } from './fake-wire';

type Entry = { event: SiteEvent; cursor: string; project?: string; person?: Role };
export type Publish = (event: SiteEvent, project?: string, person?: Role) => void;

export function eventFeed() {
  const epoch = crypto.randomUUID() + ':';
  const log: Entry[] = [];
  const followers = new Set<(entry: Entry) => void>();
  const publish: Publish = (change, project, person) => {
    const entry = { event: siteEventSchema.parse(change), project, person, cursor: epoch + (log.length + 1) };
    log.push(entry);
    for (const send of followers) send(entry);
  };
  const events: NonNullable<Handlers['events']> = ({ actor, project, signal, query: { after, wait } }) => {
    const cursor = epoch + log.length;
    const position = !after ? log.length : after === epoch + '0' ? 0 : log.findIndex(entry => entry.cursor === after) + 1;
    const reread = !!after && position === 0 && after !== epoch + '0';
    const visible = (entry: Entry) => (!entry.person || entry.person === actor)
      && (!project || !entry.project || project === entry.project);
    const missed = reread ? [] : log.slice(position).filter(visible);
    if (wait === '0') return { data: { cursor, reread, events: missed.map(item => item.event) } };
    const encoder = new TextEncoder();
    let detach: () => void;
    const body = new ReadableStream({
      start(controller) {
        const write = (frame: SiteStreamFrame) => controller.enqueue(encoder.encode(siteStreamLine(siteStreamFrameSchema.parse(frame))));
        const deliver = (entry: Entry) => {
          if (visible(entry)) write({ kind: 'event', cursor: entry.cursor, event: entry.event });
        };
        const close = () => { detach(); controller.close(); };
        detach = () => { followers.delete(deliver); signal.removeEventListener('abort', close); };
        write(reread ? { kind: 'reread', cursor } : { kind: 'heartbeat', cursor: after ?? cursor });
        missed.forEach(deliver);
        followers.add(deliver);
        signal.addEventListener('abort', close, { once: true });
      },
      cancel() { detach(); },
    });
    return new Response(body, { headers: { 'content-type': SITE_STREAM_CONTENT_TYPE } });
  };
  return { events, publish };
}
