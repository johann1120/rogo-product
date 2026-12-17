import { NextResponse, type NextRequest } from 'next/server';
import { authorizeSite, hostFor } from '@/platform/connection/host';

const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function proxy(request: NextRequest) {
  try {
    const host = hostFor(request.headers);
    if (!host) return NextResponse.next();
    const proof = await authorizeSite(request, host);
    const path = decodeURIComponent(request.nextUrl.pathname);
    if (/\.map$/i.test(path) || /^\/(?:healthz?|livez|readyz|_next\/image|_error)(?:\/|$)/i.test(path)) {
      return new NextResponse(null, { status: 404, headers: privateHeaders });
    }
    const headers = new Headers(request.headers);
    headers.set('x-rogo-session-proof', proof);
    headers.delete('x-rogo-write');
    return NextResponse.next({ request: { headers }, headers: privateHeaders });
  } catch {
    return new NextResponse(null, { status: 403, headers: privateHeaders });
  }
}
