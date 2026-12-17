import { resolvePlace, type Route } from '@/app/resolve';
import { conversationFileTypes } from '@/domains/assistant/core/services/conversation';

const served = new Set([...conversationFileTypes, 'image/svg+xml']);

function encoded(name: string) {
  return encodeURIComponent(name).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
}

export async function GET(request: Request, { params }: { params: Promise<Route & { id: string; file: string }> }) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'", 'X-Content-Type-Options': 'nosniff',
  });
  try {
    const { place, id, file } = await params;
    const { assistant } = await resolvePlace(place);
    const { name, contentType, data } = await assistant.file(id, file);
    const allowed = served.has(contentType.split(';')[0]!.trim().toLowerCase());
    const download = !allowed || new URL(request.url).searchParams.get('download') === '1';
    headers.set('Content-Type', allowed ? contentType : 'application/octet-stream');
    headers.set('Content-Disposition', download
      ? "attachment; filename*=UTF-8''" + encoded(name || 'file')
      : 'inline');
    return new Response(data, { headers });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
