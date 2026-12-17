import type { ProjectAreas, Row } from '../ports/work';

export type Choice = string;
export type Tick = 'checked' | 'mixed' | 'clear';

type Delivery = Pick<Row, 'projectIds' | 'functionalAreas'>;

export const noProject: Choice = '[]';

export function undetermined(projectId: string): Choice {
  return JSON.stringify([projectId]);
}

export function functionalArea(projectId: string, key: string): Choice {
  return JSON.stringify([projectId, key]);
}

export function choices(project: ProjectAreas): Choice[] {
  return [...project.areas.map(area => functionalArea(project.projectId, area.key)), undetermined(project.projectId)];
}

export function projectTick(project: ProjectAreas, chosen: Choice[]): Tick {
  const all = choices(project);
  const ticked = all.filter(choice => chosen.includes(choice)).length;
  return ticked === 0 ? 'clear' : ticked === all.length ? 'checked' : 'mixed';
}

export function toggleProject(project: ProjectAreas, chosen: Choice[]): Choice[] {
  const all = choices(project);
  const rest = chosen.filter(choice => !all.includes(choice));
  return projectTick(project, chosen) === 'checked' ? rest : [...rest, ...all];
}

export function toggleChoice(choice: Choice, chosen: Choice[]): Choice[] {
  return chosen.includes(choice) ? chosen.filter(other => other !== choice) : [...chosen, choice];
}

export function matchesChoice(row: Delivery, choice: Choice): boolean {
  const [projectId, key] = JSON.parse(choice) as [string?, string?];
  if (projectId === undefined) return !row.projectIds.length;
  if (!row.projectIds.includes(projectId)) return false;
  const inProject = row.functionalAreas.filter(area => area.projectId === projectId);
  return key === undefined ? !inProject.length : inProject.some(area => area.key === key);
}

export function matchesProjects(row: Delivery, chosen: Choice[]): boolean {
  return !chosen.length || chosen.some(choice => matchesChoice(row, choice));
}

export function inProject(row: Delivery, project: ProjectAreas): boolean {
  return row.projectIds.includes(project.projectId);
}

export function projectTerms(row: Delivery, projects: ProjectAreas[]): string[] {
  return projects.flatMap(project => !inProject(row, project) ? [] : [project.name,
    ...project.areas.filter(area => row.functionalAreas.some(found =>
      found.projectId === project.projectId && found.key === area.key)).map(area => area.label)]);
}

export function choiceName(choice: Choice, projects: ProjectAreas[]): string {
  const [projectId, key] = JSON.parse(choice) as [string?, string?];
  if (projectId === undefined) return 'No project';
  const project = projects.find(found => found.projectId === projectId);
  const name = project?.name ?? 'Unknown project';
  if (key === undefined) return name + ' / Not determined yet';
  return name + ' / ' + (project?.areas.find(area => area.key === key)?.label ?? key);
}

export function chosenSummary(projects: ProjectAreas[], chosen: Choice[]): string | null {
  if (!chosen.length) return null;
  const full = projects.filter(project => projectTick(project, chosen) === 'checked');
  const covered = [...full.flatMap(choices), noProject];
  const parts = [
    ...full.map(project => project.name),
    ...chosen.filter(choice => !covered.includes(choice)).map(choice => choiceName(choice, projects)),
    ...chosen.includes(noProject) ? ['No project'] : [],
  ];
  return parts.length === 1 ? parts[0]! : parts.length + ' chosen';
}
