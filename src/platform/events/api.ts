import { readSiteEvents, type SiteApi, type SiteApiOptions, type SiteEvent } from '@/shared/core-api';
import type { Change, PlaceEvents } from './port';

type Place = { productId: string; projectId: string | null };

function fromCore(event: SiteEvent): Change {
  if (event.type === 'conversation.event') return { type: event.type, id: event.id, sequence: event.seq };
  return event;
}

export function apiEvents(call: SiteApi['call'], stream: SiteApiOptions, { productId, projectId }: Place): PlaceEvents {
  const project = projectId ?? undefined;
  return {
    async after(cursor) {
      const { data } = await call('events', {
        params: { productId }, query: { project, after: cursor || undefined, wait: '0' },
      });
      return { cursor: data.cursor, reread: data.reread, events: data.events.map(fromCore) };
    },
    follow(after, signal, send) {
      return readSiteEvents(stream, {
        productId, project, after: after || undefined, signal,
        onEvent: (event, cursor) => send({ cursor, reread: false, events: [fromCore(event)] }),
        onReread: (cursor = after) => send({ cursor, reread: true, events: [] }),
        onHeartbeat: cursor => send({ cursor, reread: false, events: [] }),
      });
    },
  };
}
