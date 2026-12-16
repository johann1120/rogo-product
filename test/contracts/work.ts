import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function workContract({ connect, ids }: Fixture<'work'>) {
  it('reads a listed request with its project and conceals unknown and out-of-place work', async () => {
    const { work } = await connect();
    const row = (await work.list()).rows.find(item => item.id === ids.request)!;
    expect(row.projectId).toBe(ids.project);
    expect(await work.request(ids.request)).toMatchObject({ ...row, status: { ...row.status, computedAt: expect.any(String) } });
    await expect(work.request(ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const elsewhere = await connect('requester', ids.otherProject);
    await expect(elsewhere.work.request(ids.request)).rejects.toMatchObject({ code: 'NOT_FOUND' });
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
    const matches = await work.similar((await work.request(ids.request)).title, ids.project);
    expect(Array.isArray(matches)).toBe(true);
  });
}
