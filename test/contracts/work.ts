import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function workContract({ connect, ids }: Fixture<'work'>) {
  it('reads a listed request without a project and conceals unknown and out-of-place work', async () => {
    const { work } = await connect();
    const row = (await work.list()).rows.find(item => item.id === ids.request)!;
    expect(row).not.toHaveProperty('projectId');
    expect(await work.request(ids.request)).toMatchObject({ ...row, status: { ...row.status, computedAt: expect.any(String) } });
    await expect(work.request(ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(connect('requester', ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps related summaries unique, excludes the request and includes status', async () => {
    const { work } = await connect();
    const { similar, nearby } = (await work.related([ids.request]))[ids.request]!;
    const found = [...similar, ...nearby];
    for (const summary of found) {
      expect(summary).not.toHaveProperty('text');
      expect(summary.status.label).toBeTruthy();
      expect(summary.id).not.toBe(ids.request);
    }
    expect(new Set(found.map(item => item.id)).size).toBe(found.length);
    const matches = await work.similar((await work.request(ids.request)).title);
    expect(Array.isArray(matches)).toBe(true);
  });

  it('names each project with its functional areas, and every request’s functional areas among them', async () => {
    const { work } = await connect();
    const projects = await work.projectAreas();
    expect(projects.length).toBeGreaterThan(0);
    const known = new Set(projects.flatMap(project => project.areas.map(area => project.projectId + ':' + area.key)));
    const { rows } = await work.list();
    for (const row of rows) {
      for (const area of row.functionalAreas) {
        expect(known.has(area.projectId + ':' + area.key)).toBe(true);
        expect(row.projectIds).toContain(area.projectId);
      }
    }
    expect(rows.some(row => row.functionalAreas.length)).toBe(true);
    expect(rows.some(row => row.projectIds.length && !row.functionalAreas.length)).toBe(true);
    for (const project of projects) expect(project.name).toBeTruthy();
  });
}
