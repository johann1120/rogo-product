import type { FunctionalArea, ProjectAreas, Row } from '../core/ports/work';

export const sampleProjects: ProjectAreas[] = [
  { projectId: 'web', name: 'Card app', areas: [
    { key: 'card-layout', label: 'Card layout' },
    { key: 'compare-search', label: 'Compare and search' },
  ] },
  { projectId: 'feed', name: 'Data feed', areas: [
    { key: 'field-mapping', label: 'Field mapping' },
    { key: 'release-loading', label: 'Release loading' },
    { key: 'publishing', label: 'Publishing' },
  ] },
];

const functional: Record<string, FunctionalArea> = {
  cards: { projectId: 'web', key: 'card-layout' },
  detail: { projectId: 'web', key: 'card-layout' },
  compare: { projectId: 'web', key: 'compare-search' },
  speech: { projectId: 'web', key: 'compare-search' },
  fields: { projectId: 'feed', key: 'field-mapping' },
  editor: { projectId: 'feed', key: 'field-mapping' },
  release: { projectId: 'feed', key: 'release-loading' },
  runs: { projectId: 'feed', key: 'release-loading' },
  bundles: { projectId: 'feed', key: 'publishing' },
  sim: { projectId: 'feed', key: 'publishing' },
};

const projectOnly: Record<string, string> = { motion: 'web', chat: 'web', checks: 'feed' };

export function sampleDelivery(areas: string[]): Pick<Row, 'projectIds' | 'functionalAreas'> {
  const found = areas.flatMap(area => functional[area] ? [functional[area]] : []);
  const functionalAreas = found.filter((entry, index) =>
    found.findIndex(other => other.projectId === entry.projectId && other.key === entry.key) === index);
  const projects = [...functionalAreas.map(entry => entry.projectId), ...areas.flatMap(area => projectOnly[area] ?? [])];
  return { projectIds: [...new Set(projects)], functionalAreas };
}
