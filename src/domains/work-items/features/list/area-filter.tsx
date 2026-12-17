import type { Area } from '../../../areas/core/ports/areas';
import type { Row } from '../../core/ports/work';
import { areaPath, selection, toggleArea, unassigned } from '../../core/services/areas';
import { filterWork } from '../../core/services/list';
import { Popover, Tag } from '@/shared/ui/controls';

type Props = { areas: Area[]; chosen: string[]; update: (ids: string[]) => void };

export function AreaFilter({ label, areas, chosen, update, pool }: Props & { label: string; pool: Row[] }) {
  return <Popover label="Choose areas" trigger={<>{label} <span className="muted">{chosen.length || 'All'}</span></>}>
    {[...areas, unassigned].map(area => {
      const state = selection(area, areas, chosen);
      return <label key={area.id} className="area-option" style={{ paddingInlineStart: 8 + Math.min(7, area.ancestors.length) * 18 }}>
        <input type="checkbox" aria-label={area.name} checked={state === 'checked'}
          ref={node => { if (node) node.indeterminate = state === 'mixed'; }}
          onChange={() => update(toggleArea(area, areas, chosen))} />
        <span>{area.ancestors.length ? area.name : <strong>{area.name}</strong>}</span>
        <small>{filterWork(pool, areas, [area.id]).length}</small>
      </label>;
    })}
    {chosen.length > 0 && <button className="text-action" onClick={() => update([])}>Show all areas</button>}
  </Popover>;
}

export function AreaTags({ areas, chosen, update }: Props) {
  if (!chosen.length) return null;
  return <div className="area-tags" role="group" aria-label="Chosen areas">
    {chosen.map(id => <Tag key={id} name={areaPath(areas, id).join(' / ')}
      remove={() => update(chosen.filter(other => other !== id))} />)}
    <button className="text-action" onClick={() => update([])}>Show all areas</button>
  </div>;
}
