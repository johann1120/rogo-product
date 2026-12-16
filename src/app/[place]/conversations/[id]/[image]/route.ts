import { resolvePlace, type Route } from '@/app/resolve';

export async function GET(_: Request, { params }: { params: Promise<Route & { id: string; image: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'" });
  try {
    const { place, id, image } = await params;
    const { assistant } = await resolvePlace(place);
    const result = await assistant.image(id, image);
    headers.set('Content-Type', result.contentType);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(result.data, { headers });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
