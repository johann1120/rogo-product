import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Areas } from '../core/ports/areas';
import type { AreaWrites } from '../core/ports/area-writes';
import { checkChange, validChange } from '../core/services/area-change';
import { areaTree, type AreaState } from '../core/services/tree';

type Node = { id: string; name: string; parent?: string };

const nodes: Node[] = [
  {id: "views",name: "Product views"},
  {id: "cards",name: "Cards",parent: "views"},
  {id: "detail",name: "Detail view",parent: "views"},
  {id: "compare",name: "Compare view",parent: "views"},
  {id: "convo",name: "Conversation"},
  {id: "speech",name: "Speech matching",parent: "convo"},
  {id: "motion",name: "Motion",parent: "convo"},
  {id: "mapping",name: "Mapping"},
  {id: "fields",name: "Field mapping",parent: "mapping"},
  {id: "checks",name: "Mapping checks",parent: "mapping"},
  {id: "editor",name: "Mapping editor",parent: "mapping"},
  {id: "publish",name: "Publishing"},
  {id: "bundles",name: "Source bundles",parent: "publish"},
  {id: "release",name: "Bundle publishing",parent: "publish"},
  {id: "sim",name: "Simulator",parent: "publish"},
  {id: "tests",name: "Tests and chat"},
  {id: "runs",name: "Test runs",parent: "tests"},
  {id: "chat",name: "Chat",parent: "tests"},
];

export function createAreaState(source = nodes, depth = 0): AreaState {
  const items = source.map(({ id, name, parent }) => ({
    id, name, parentId: parent ?? null, archived: false, version: 1,
  }));
  return { items, depth };
}

function readAreas(state: AreaState): Areas {
  return { async tree() { return areaTree(state); } };
}

export function sampleAreas(source = nodes, depth = 0): Areas {
  return readAreas(createAreaState(source, depth));
}

export function managedAreas(state: AreaState, allowed: boolean, once: Once, changed: (id: string) => void) {
  const writes: AreaWrites = {
    async apply(change) {
      validChange(change);
      if (!allowed) throw new SiteError('NOT_ALLOWED');
      const target = change.kind === 'add' ? change.parentId ?? '' : change.id;
      return once(change.operationId, 'area.' + change.kind, target, change, () => {
        checkChange(areaTree(state), change);
        const id = change.kind === 'add' ? crypto.randomUUID() : change.id;
        if (change.kind === 'add') {
          state.items.push({ id, parentId: change.parentId, name: change.name.trim(), version: 1, archived: false });
        } else {
          const item = state.items.find(candidate => candidate.id === id)!;
          if (change.kind === 'rename') item.name = change.name.trim();
          if (change.kind === 'move') item.parentId = change.parentId;
          if (change.kind === 'archive') item.archived = true;
          item.version++;
        }
        const result = areaTree(state).areas.find(area => area.id === id)!;
        changed(id);
        return result;
      });
    },
  };
  return { read: readAreas(state), writes };
}
