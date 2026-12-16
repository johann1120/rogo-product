import { resolvePlace, type Route } from '@/app/resolve';

export async function GET(_: Request, { params }: { params: Promise<Route & { id: string; file: string }> }) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  try {
    const { place, id, file } = await params;
    const { files } = await resolvePlace(place);
    const { data, contentType, name } = await files.read(id, file);
    headers.set('Content-Type', contentType);
    headers.set('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(name));
    return new Response(data, { headers });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
