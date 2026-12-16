import { resolvePlace, type Route } from '@/app/resolve';
import { pageError } from '@/shared/primitives/errors';
import type { EventPage, PlaceEvents } from '@/platform/events/port';

function stream(events: PlaceEvents, cursor: string, signal: AbortSignal) {
  const abort = new AbortController();
  const lifetime = AbortSignal.any([signal, abort.signal]);
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (lifetime.aborted) return controller.close();
      let timer: ReturnType<typeof setTimeout>;
      const stop = () => {
        clearTimeout(timer);
        if (!abort.signal.aborted) controller.close();
      };
      lifetime.addEventListener('abort', stop, { once: true });
      const send = (page: EventPage) => {
        if (!lifetime.aborted) controller.enqueue(encoder.encode('data: ' + JSON.stringify(page) + '\n\n'));
      };
      const finish = (error?: unknown) => {
        if (lifetime.aborted) return;
        if (error) controller.error(error);
        else controller.close();
        abort.abort();
      };
      if (events.follow) {
        void events.follow(cursor, lifetime, send).then(() => finish(), finish);
        return;
      }
      let silent = 0;
      async function poll() {
        const page = await events.after(cursor);
        if (lifetime.aborted) return;
        if (page.cursor !== cursor || page.reread || silent === 0) {
          send(page);
          cursor = page.cursor;
        }
        silent = (silent + 1) % 20;
        timer = setTimeout(() => void poll().catch(finish), 600);
      }
      void poll().catch(finish);
    },
    cancel() { abort.abort(); },
  });
}

export async function GET(request: Request, { params }: { params: Promise<Route> }) {
  const input = new URL(request.url).searchParams;
  const cursor = input.get('after') ?? '0';
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Accept' };
  if (input.getAll('after').length > 1 || !cursor || cursor.length > 80) {
    return Response.json({ code: 'INVALID' }, { status: 400, headers });
  }
  try {
    const { events } = await resolvePlace((await params).place);
    if (request.headers.get('accept')?.includes('text/event-stream')) {
      return new Response(stream(events, cursor, request.signal), {
        headers: { ...headers, 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' },
      });
    }
    return Response.json(await events.after(cursor), { headers });
  } catch (error) {
    const { code } = pageError(error);
    return Response.json({ code }, { status: code === 'NOT_FOUND' ? 404 : 503, headers });
  }
}
