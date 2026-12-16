import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function eventsContract({ ids, connect, emit }: Fixture<'cursor' | 'events'>) {
  it('delivers a change in its own project once and advances the cursor', async () => {
    const { events, cursor } = await connect();
    const elsewhere = await connect('requester', ids.otherProject);
    await emit();
    const page = await events.after(cursor);
    expect(page.reread).toBe(false);
    expect(page.cursor).not.toBe(cursor);
    const change = { type: 'request.changed', id: ids.request };
    expect(page.events).toContainEqual(change);
    expect((await events.after(page.cursor)).events).not.toContainEqual(change);
    expect((await elsewhere.events.after(elsewhere.cursor)).events).not.toContainEqual(change);
  });

  it('asks the caller to re-read after a cursor from another epoch', async () => {
    const { events } = await connect();
    const gap = await events.after('other:1');
    expect(gap).toEqual({ reread: true, events: [], cursor: expect.any(String) });
    expect((await events.after(gap.cursor)).reread).toBe(false);
  });
}
