import type { SiteApi, WorkListSettings } from '@/shared/core-api';
import type { ListSettings, Settings } from '../../core/ports/settings';
import { validateSettings } from '../../core/services/settings';

type Place = { productId: string; projectId: string | null };
type Grouping = NonNullable<WorkListSettings['grouping']>;
const names = {
  area: 'Area', status: 'Status', kind: 'Kind', askedBy: 'Asked by', none: 'Nothing',
} as const satisfies Record<Grouping, ListSettings['grouping']>;
const modes = new Map(Object.entries(names).map(([mode, name]) => [name, mode as Grouping]));

function fromCore(value: WorkListSettings): ListSettings {
  return {
    grouping: names[value.grouping ?? value.groupBy],
    areas: value.areaIds,
    view: value.status === 'label' ? 'Label' : 'Line',
    who: value.owner === 'mine' ? 'Mine' : 'Everyone',
  };
}

function toCore(value: ListSettings): WorkListSettings {
  const grouping = modes.get(value.grouping)!;
  return {
    grouping,
    groupBy: grouping === 'area' ? 'area' : 'none',
    areaIds: value.areas,
    status: value.view === 'Label' ? 'label' : 'line',
    owner: value.who === 'Mine' ? 'mine' : 'everyone',
  };
}

export function apiSettings(call: SiteApi['call'], { productId, projectId }: Place, areas: { id: string }[]): Settings {
  const scope = { params: { productId }, query: { project: projectId ?? undefined } };
  return {
    async read() {
      const { data } = await call('workListSettings', scope);
      return validateSettings(fromCore(data), areas);
    },
    async save(value) {
      const body = toCore(validateSettings(value, areas));
      await call('saveWorkListSettings', { ...scope, body });
    },
  };
}
