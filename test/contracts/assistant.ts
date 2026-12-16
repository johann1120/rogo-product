import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function assistantContract({ connect, ids, op, revoke }: Fixture) {
  it('resumes the same conversation only for the same person and subject', async () => {
    const { assistant } = await connect();
    const area = { kind: 'area', id: ids.area } as const;
    const thread = await assistant.open(op(), area);
    expect((await (await connect()).assistant.open(op(), area)).id).toBe(thread.id);
    expect((await assistant.list()).map(item => item.id)).toContain(thread.id);
    const owner = (await connect('owner')).assistant;
    expect((await owner.list()).map(item => item.id)).not.toContain(thread.id);
    await expect(owner.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(owner.send(op(), thread.id, 'Change')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(owner.close(op(), thread.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await assistant.close(op(), thread.id);
    expect((await assistant.events(thread.id, 0)).thread.state).toBe('Ended');
  });

  it('refuses a Viewer and checks permission again after a grant changes', async () => {
    const subject = { kind: 'request', id: ids.request } as const;
    const thread = await (await connect()).assistant.open(op(), subject);
    const viewer = (await connect('viewer')).assistant;
    await expect(viewer.open(op(), subject)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.list()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.send(op(), thread.id, 'Try this')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(viewer.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await revoke();
    await expect((await connect()).assistant.events(thread.id, 0)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it('delivers one message per browser id and refuses different text under it', async () => {
    const { assistant } = await connect();
    const { id } = await assistant.open(op(), { kind: 'product', id: ids.product });
    const key = op();
    const text = 'The annual rate is clipped.';
    await assistant.send(key, id, text);
    await assistant.send(key, id, text);
    await expect(assistant.send(key, id, 'Another message')).rejects.toMatchObject({ code: 'INVALID' });
    const { events, cursor } = await assistant.events(id, 0);
    expect(events.filter(turn => turn.message?.author === 'You' && turn.message.text === text)).toHaveLength(1);
    expect((await assistant.events(id, cursor)).events.every(event => event.sequence > cursor)).toBe(true);
  });
}
