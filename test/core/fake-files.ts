import { SITE_FILE_MAX_BYTES, type SiteFile, type SiteRequestDetail } from '@/shared/core-api';
import type { Role } from '../contracts/fixture';
import { refuse, type Scope } from './fake-wire';

type Binary = { name: string; contentType: string; data: Uint8Array<ArrayBuffer>; project?: string; actor?: Role };

export function fakeFiles() {
  const stored = new Map<string, Binary>();
  function attach(request: SiteRequestDetail, name: string, contentType: string, data: Uint8Array<ArrayBuffer>) {
    if (data.byteLength > SITE_FILE_MAX_BYTES) refuse('INVALID', 'file_too_large');
    if (!data.byteLength) refuse('INVALID');
    const existing = request.files.find(file => file.name === name && Buffer.from(data).equals(stored.get(file.id)!.data));
    if (existing) return existing;
    const file: SiteFile = { id: crypto.randomUUID(), name, contentType, bytes: data.byteLength, createdAt: new Date().toISOString() };
    stored.set(file.id, { name, contentType, data, project: request.projectIds[0] });
    request.files.push(file);
    return file;
  }

  function image(actor: Role) {
    const id = crypto.randomUUID();
    const data = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
    stored.set(id, { name: 'card.png', contentType: 'image/png', data, actor });
    return id;
  }

  function upload(actor: Role, name: string, contentType: string, data: Uint8Array<ArrayBuffer>): SiteFile {
    if (data.byteLength > SITE_FILE_MAX_BYTES) refuse('INVALID', 'file_too_large');
    if (!data.byteLength) refuse('INVALID');
    const file: SiteFile = { id: crypto.randomUUID(), name, contentType, bytes: data.byteLength, createdAt: new Date().toISOString() };
    stored.set(file.id, { name, contentType, data, actor });
    return file;
  }

  function sent(actor: Role, id: string): SiteFile {
    const item = stored.get(id);
    if (!item || item.actor !== actor) refuse('NOT_FOUND');
    return { id, name: item.name, contentType: item.contentType, bytes: item.data.byteLength, createdAt: new Date().toISOString() };
  }

  function file({ id, actor, project, role }: Scope) {
    const item = stored.get(id);
    if (!item || (project && item.project && item.project !== project)) refuse('NOT_FOUND');
    if (item.actor && (item.actor !== actor || role === 'viewer')) refuse('NOT_FOUND');
    const disposition = item.contentType.startsWith('image/') ? 'inline' : 'attachment';
    return new Response(item.data, { headers: {
      'cache-control': 'no-store', 'content-type': item.contentType,
      'content-length': String(item.data.byteLength),
      'content-disposition': disposition + "; filename*=UTF-8''" + encodeURIComponent(item.name),
    } });
  }
  function info(id: string) {
    const item = stored.get(id);
    return item && { name: item.name, contentType: item.contentType, bytes: item.data.byteLength };
  }
  return { attach, image, upload, sent, file, info };
}

export type FakeFiles = ReturnType<typeof fakeFiles>;
