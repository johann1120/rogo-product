import type { SiteApi, SiteCreateRequestBody, SiteRequestKind } from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { RequestItem } from '../../core/ports/work';
import type { Files, WorkWrites } from '../../core/ports/writes';
import { text, validateDraft, validateEdit, validateFile } from '../../core/services/validation';
import { kinds } from './work';

type Place = { productId: string };
type Requests = { request(id: string): Promise<Pick<RequestItem, 'files'>> };
const coreKinds = new Map(Object.entries(kinds).map(([key, value]) => [value, key as SiteRequestKind]));

export function apiWrites(api: Pick<SiteApi, 'call' | 'download' | 'upload'>, place: Place, work: Requests) {
  const params = { productId: place.productId };
  const query = {};
  const writes: WorkWrites = {
    async create(opId, input) {
      const { kind, areas, ...draft } = validateDraft(input);
      const body: SiteCreateRequestBody = { ...draft, opId, kind: coreKinds.get(kind)!, areaIds: areas };
      const { data } = await api.call('createRequest', { params, query, body });
      return data.id;
    },
    async edit(opId, id, input) {
      const { areas, ...change } = validateEdit(input);
      await api.call('editRequest', { params: { ...params, id }, query, body: { ...change, opId, areaIds: areas } });
    },
    async note(opId, id, value) {
      const body = { opId, text: text(value) };
      const { data } = await api.call('addNote', { params: { ...params, id }, query, body });
      return data;
    },
    async attach(_operationId, id, input) {
      const { name, contentType, data } = validateFile(input);
      return api.upload({ params: { ...params, id }, query: { ...query, name, contentType }, data });
    },
  };
  const files: Files = {
    async read(id, fileId) {
      const request = await work.request(id);
      const file = request.files.find(item => item.id === fileId);
      if (!file) throw new SiteError('NOT_FOUND');
      const { data, contentType, name } = await api.download({ params: { ...params, id: fileId }, query });
      return { data, contentType, name: name ?? file.name };
    },
  };
  return { writes, files };
}
