import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function progressContract({ connect, ids }: Fixture<'work' | 'progress'>) {
  it('addresses a question only to a person allowed to respond', async () => {
    for (const role of ['requester', 'viewer'] as const) {
      const { work, progress } = await connect(role);
      const waitingOn = role === 'viewer' ? 'delivery' : 'you';
      expect((await work.request(ids.waiting)).status.waitingOn).toBe(waitingOn);
      const row = (await work.list()).rows.find(item => item.id === ids.waiting);
      expect(row?.status.waitingOn).toBe(waitingOn);
      for (const flow of await progress.workflows(ids.waiting)) expect(flow.status.waitingOn).toBe(waitingOn);
    }
  });

  it('gives the same ordered stations on the page and in the overview', async () => {
    const { work, progress } = await connect();
    const stations = await progress.stations();
    expect(stations.length).toBeGreaterThan(0);
    const request = await work.request(ids.request);
    expect(request.status.states).toHaveLength(stations.length);
    for (const flow of await progress.workflows(ids.request)) {
      expect(flow.stations.map(item => item.name)).toEqual(stations);
      expect(flow.stations.map(item => item.state)).toEqual(flow.status.states);
    }
  });

  it('keeps the ordered parts under one status in both the list and the request', async () => {
    const { work, progress } = await connect();
    const item = await work.request(ids.multipart);
    const rows = (await work.list()).rows.filter(row => row.id === ids.multipart);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status.label).toBe(item.status.label);
    const parts = item.status.parts ?? [];
    expect(parts).toHaveLength(2);
    const waiting = parts.find(part => part.waitsFor.length);
    expect(waiting?.waitsFor).toEqual([parts.find(part => part !== waiting)?.id]);
    for (const flow of await progress.workflows(ids.multipart)) {
      expect(parts.some(part => part.id === flow.partId)).toBe(true);
    }
  });

  it('refuses to disclose missing workflows', async () => {
    await expect((await connect()).progress.workflows(ids.missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
}
