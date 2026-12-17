import type { SiteArea } from '@/shared/core-api';
import type { Ids } from '../contracts/fixture';
import type { Publish } from './fake-events';
import { receipts, refuse, type Handlers, type Scope } from './fake-wire';

export function areaHandlers(ids: Ids, publish: Publish, enforced = false): Handlers {
  const replay = receipts();
  const areas: SiteArea[] = [
    { id: ids.root, name: 'Product views', parentId: null, order: 0, archived: false, version: 1, canAdd: !enforced },
    { id: ids.area, name: 'Cards', parentId: ids.root, order: 0, archived: false, version: 1, canAdd: true },
    { id: ids.destination, name: 'Detail view', parentId: ids.root, order: 1, archived: false, version: 1, canAdd: true },
  ];

  function checked(id: string, version?: number) {
    const area = areas.find(item => item.id === id);
    if (!area) refuse('NOT_FOUND');
    if (version !== undefined && version !== area.version) refuse('INVALID', 'stale_version');
    return area;
  }

  function destination(id: string | null, version?: number) {
    if (!id && enforced) refuse('INVALID', 'area_level_closed');
    if (id && !checked(id, version).canAdd) refuse('INVALID', 'area_level_closed');
    return id;
  }

  function edit({ actor, id, body }: Scope & { body: { opId: string; version: number } }, patch: () => Partial<SiteArea>) {
    return replay(actor, 'area:' + id, body, () => {
      const item = checked(id, body.version);
      Object.assign(item, patch());
      item.version++;
      publish({ type: 'areas.changed' });
      return { data: item };
    });
  }

  return {
    areas: () => ({ data: areas, canAddRoot: !enforced }),
    createArea({ actor, body }) {
      return replay(actor, 'createArea', body, () => {
        const parentId = destination(body.parentId, body.parentVersion);
        const item = {
          id: crypto.randomUUID(), name: body.name, parentId,
          order: areas.length, archived: false, version: 1, canAdd: true,
        };
        areas.push(item);
        publish({ type: 'areas.changed' });
        return { data: item };
      });
    },
    renameArea: input => edit(input, () => ({ name: input.body.name })),
    moveArea: input => edit(input, () => ({ parentId: destination(input.body.parentId) })),
    archiveArea: input => edit(input, () => ({ archived: input.body.archived, canAdd: !input.body.archived })),
  };
}
