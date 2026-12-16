import { GET } from '@/app/[place]/events/route';

export class RouteStream {
  private readonly abort = new AbortController();
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;

  constructor(url: string) {
    void this.receive(new URL(url, 'http://localhost')).catch(() => {
      if (!this.abort.signal.aborted) this.onerror?.();
    });
  }

  private async receive(url: URL) {
    const place = decodeURIComponent(url.pathname.split('/')[1]!);
    const response = await GET(new Request(url.href, {
      signal: this.abort.signal, headers: { accept: 'text/event-stream' },
    }), { params: Promise.resolve({ place }) });
    if (!response.ok) throw new Error('Events unavailable');
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    try {
      while (!this.abort.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) return;
        this.onmessage?.({ data: decoder.decode(value).slice(6).trim() });
      }
    } finally {
      await reader.cancel();
    }
  }

  close() { this.abort.abort(); }
}
