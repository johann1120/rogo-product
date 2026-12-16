import type { SiteApi, SiteArea } from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Area, Areas } from '../../core/ports/areas';
import type { AreaChange, AreaWrites } from '../../core/ports/area-writes';
import { validChange } from '../../core/services/area-change';
import { ancestorPaths } from '../tree';

type Place = { productId: string; projectId: string | null };
type Changes = { [K in AreaChange['kind']]: Extract<AreaChange, { kind: K }> };
type Commands = { [K in keyof Changes]: (change: Changes[K]) => Promise<{ data: SiteArea }> };

function scope({ productId, projectId }: Place) {
  return { params: { productId }, query: { project: projectId ?? undefined } };
}

function fromCore(item: SiteArea, ancestors: string[]): Area {
  return { ...item, ancestors, canAdd: item.canAdd ?? false };
}

export function apiAreas(call: SiteApi['call'], place: Place): Areas {
  return {
    async tree() {
      const { data, canAddRoot = false } = await call('areas', scope(place));
      const paths = ancestorPaths(data);
      return { areas: data.map(item => fromCore(item, paths.get(item.id)!)), canAddRoot };
    },
  };
}

export function apiAreaWrites(call: SiteApi['call'], place: Place): AreaWrites {
  const { params, query } = scope(place);
  const commands: Commands = {
    add: ({ operationId: opId, parentId, version, name }) => call('createArea', {
      params, query, body: { opId, parentId, name, ...(parentId !== null && { parentVersion: version }) },
    }),
    rename: ({ operationId: opId, id, version, name }) => call('renameArea', {
      params: { ...params, id }, query, body: { opId, version, name },
    }),
    move: ({ operationId: opId, id, version, parentId }) => call('moveArea', {
      params: { ...params, id }, query, body: { opId, version, parentId },
    }),
    archive: ({ operationId: opId, id, version }) => call('archiveArea', {
      params: { ...params, id }, query, body: { opId, version, archived: true },
    }),
  };
  function send<K extends keyof Changes>(kind: K, change: Changes[K]) {
    return commands[kind](change);
  }
  return {
    async apply(change) {
      validChange(change);
      const { data: area } = await send(change.kind, change);
      if (area.parentId === null) return fromCore(area, []);
      const { data } = await call('areas', { params, query });
      const path = ancestorPaths(data).get(area.parentId);
      if (!path) throw new SiteError('UNAVAILABLE');
      return fromCore(area, [...path, area.parentId]);
    },
  };
}
