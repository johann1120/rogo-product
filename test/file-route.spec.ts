import { beforeEach, expect, it, vi } from 'vitest';
import type { Download } from '@/domains/assistant/core/ports/assistant';
import { SiteError } from '@/shared/primitives/errors';

const file = vi.fn<(id: string, fileId: string) => Promise<Download>>();
vi.mock('@/app/resolve', () => ({ resolvePlace: vi.fn(async () => ({ assistant: { file } })) }));
const { GET } = await import('@/app/[place]/conversations/[id]/[file]/route');

const data = new TextEncoder().encode('<script>alert(1)</script>');
const read = (query = '') =>
  GET(new Request('http://localhost/' + query), { params: Promise.resolve({ place: 'visuals', id: 'chat', file: 'f1' }) });

beforeEach(() => { file.mockReset(); });

it('never serves a stored type outside the conversation types, and downloads it instead', async () => {
  for (const contentType of ['text/html', 'text/html; charset=utf-8', 'application/xhtml+xml', 'image/svg']) {
    file.mockResolvedValueOnce({ name: 'page.html', contentType, data });
    const reply = await read();
    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toBe('application/octet-stream');
    expect(reply.headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''page.html");
    expect(reply.headers.get('x-content-type-options')).toBe('nosniff');
    expect(reply.headers.get('content-security-policy')).toBe("default-src 'none'");
  }
  expect(file).toHaveBeenLastCalledWith('chat', 'f1');
});

it('serves an allowed type inline, or as an attachment with an encoded name or a fallback', async () => {
  file.mockResolvedValue({ name: 'Q1 ’26 *final*.csv', contentType: 'text/csv; charset=utf-8', data });
  const inline = await read();
  expect(inline.headers.get('content-type')).toBe('text/csv; charset=utf-8');
  expect(inline.headers.get('content-disposition')).toBe('inline');
  expect(inline.headers.get('cache-control')).toBe('private, no-store');
  const attached = await read('?download=1');
  expect(attached.headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''Q1%20%E2%80%9926%20%2Afinal%2A.csv");
  file.mockResolvedValue({ contentType: 'application/pdf', data });
  expect((await read('?download=1')).headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''file");
});

it('answers a missing or refused file with an empty private 404', async () => {
  file.mockRejectedValue(new SiteError('NOT_FOUND'));
  const reply = await read();
  expect(reply.status).toBe(404);
  expect(reply.headers.get('cache-control')).toBe('private, no-store');
  expect(reply.headers.get('content-disposition')).toBeNull();
  expect(await reply.text()).toBe('');
});
