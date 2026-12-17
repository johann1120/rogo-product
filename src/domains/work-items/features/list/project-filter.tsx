import type { ProjectAreas, Row } from '../../core/ports/work';
import {
  chosenSummary, functionalArea, inProject, matchesChoice, noProject, projectTick, toggleChoice,
  toggleProject, undetermined, type Choice, type Tick,
} from '../../core/services/projects';
import { Popover } from '@/shared/ui/controls';

type Props = { projects: ProjectAreas[]; chosen: Choice[]; update: (next: Choice[]) => void; pool: Row[] };

function Option({ name, tick, count, toggle, className }: {
  name: string; tick: Tick; count: number; toggle: () => void; className: string;
}) {
  return <label className={'project-option ' + className}>
    <input type="checkbox" checked={tick === 'checked'} onChange={toggle}
      ref={node => { if (node) node.indeterminate = tick === 'mixed'; }} />
    <span>{name}</span>
    <small aria-hidden>{count}</small>
  </label>;
}

export function ProjectFilter({ projects, chosen, update, pool }: Props) {
  const summary = chosenSummary(projects, chosen);
  const count = (choice: Choice) => pool.filter(row => matchesChoice(row, choice)).length;
  const one = (choice: Choice) => ({
    tick: chosen.includes(choice) ? 'checked' as const : 'clear' as const,
    count: count(choice),
    toggle: () => update(toggleChoice(choice, chosen)),
  });

  return <div className="project-filter" data-chosen={!!summary}>
    <Popover label="Choose projects and functional areas" trigger={<>Project <span className="chosen">{summary ?? 'All'}</span></>}>
      {close => <>
        <div className="project-options">
          {projects.map(project => <div key={project.projectId} role="group" aria-label={project.name} className="project-group">
            <Option className="project" name={project.name} tick={projectTick(project, chosen)}
              count={pool.filter(row => inProject(row, project)).length}
              toggle={() => update(toggleProject(project, chosen))} />
            {project.areas.map(area => <Option key={area.key} className="nested" name={area.label}
              {...one(functionalArea(project.projectId, area.key))} />)}
            <Option className="nested quiet" name="Not determined yet" {...one(undetermined(project.projectId))} />
          </div>)}
          <Option className="project quiet" name="No project" {...one(noProject)} />
        </div>
        <div className="project-actions">
          <button type="button" className="text-action" aria-disabled={!chosen.length}
            onClick={() => { if (chosen.length) update([]); }}>Clear</button>
          <button type="button" className="primary" onClick={close}>Done</button>
        </div>
      </>}
    </Popover>
  </div>;
}
