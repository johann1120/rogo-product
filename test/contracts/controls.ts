import { expect, it } from 'vitest';
import type { Fixture } from './fixture';
import type { Draft } from '@/domains/work-items/core/ports/writes';

type Cases = { built: string; review: string };
const draft: Draft = { kind: 'Request', title: 'Show the fee on the card', text: 'Next to the rate', areas: [] };

export function controlsContract({ connect, op }: Fixture, cases: Cases) {
  async function made() {
    const owner = await connect('owner');
    const id = await owner.writes.create(op(), draft);
    return { ...owner, id };
  }

  it('offers start on work that has not started, holds it and resumes it', async () => {
    const { controls, work, id } = await made();
    const first = await controls.read(id);
    expect(first).toMatchObject({ start: { offered: true }, hold: { offered: true }, held: null, preview: null,
      resume: { offered: false, reason: 'It is not on hold.' }, release: { offered: false, reason: 'Nothing is waiting to be released.' } });
    expect((await work.request(id)).status).toMatchObject({ bucket: 'open', start: 'you' });
    const held = await controls.act(op(), id, 'hold', first.version);
    expect(held).toMatchObject({ act: 'hold', done: [id], controls: {
      held: { by: expect.any(String) }, start: { offered: false, reason: 'It is on hold. Resume it first.' }, resume: { offered: true },
    } });
    expect((await work.request(id)).status).toMatchObject({ label: 'On hold', held: true, waitingOn: null });
    const resumed = await controls.act(op(), id, 'resume', held.controls.version);
    expect(resumed.controls).toMatchObject({ held: null, start: { offered: true } });
    const started = await controls.act(op(), id, 'start', resumed.controls.version);
    expect(started.controls).toMatchObject({ start: { offered: false, reason: 'It has started already.' }, cancel: { offered: true } });
    expect((await work.request(id)).status.bucket).toBe('flight');
  });

  it('cancels work that is not built and refuses it once built, with the reason', async () => {
    const { controls, work, id } = await made();
    const canceled = await controls.act(op(), id, 'cancel', (await controls.read(id)).version);
    expect(canceled.controls.cancel).toEqual({ offered: false, reason: 'It is finished.' });
    expect((await work.request(id)).status).toMatchObject({ bucket: 'done', label: 'Canceled' });
    const built = await controls.read(cases.built);
    expect(built.cancel).toEqual({ offered: false, reason: 'The work is built; ask the delivery team.' });
    await expect(controls.act(op(), cases.built, 'cancel', built.version))
      .rejects.toMatchObject({ code: 'INVALID', reason: 'not_offered', message: 'The work is built; ask the delivery team.' });
  });

  it('offers release with a preview only on work waiting to be released', async () => {
    const { controls, work } = await connect('owner');
    const review = await controls.read(cases.review);
    expect(review).toMatchObject({ release: { offered: true }, preview: expect.stringMatching(/^https:\/\//) });
    const released = await controls.act(op(), cases.review, 'release', review.version);
    expect(released.controls).toMatchObject({ release: { offered: false }, preview: null });
    expect((await work.request(cases.review)).status.bucket).toBe('done');
  });

  it('replays an act once, refuses a reused operation and a stale version', async () => {
    const { controls, id } = await made();
    const { version } = await controls.read(id);
    const key = op();
    const held = await controls.act(key, id, 'hold', version);
    expect(await controls.act(key, id, 'hold', version)).toEqual(held);
    await expect(controls.act(key, id, 'hold', held.controls.version)).rejects.toMatchObject({ code: 'INVALID' });
    await expect(controls.act(op(), id, 'resume', version)).rejects.toMatchObject({ code: 'INVALID', reason: 'stale_version' });
  });

  it('keeps the controls and the work policy to the product owner', async () => {
    const { id } = await made();
    for (const role of ['requester', 'viewer'] as const) {
      const { controls, policies } = await connect(role);
      await expect(controls.read(id)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
      await expect(controls.act(op(), id, 'hold', 'any')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
      await expect(policies.read()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    }
    const { controls } = await connect('owner');
    await expect(controls.read(crypto.randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('saves the work policy once, refuses a stale one and shows an automatic start', async () => {
    const { policies, work, id } = await made();
    const policy = await policies.read();
    expect(policy).toMatchObject({ accept: 'manual', start: 'manual', release: 'manual', paused: [] });
    const change = { version: policy.version, accept: 'manual', start: 'auto', release: 'manual' } as const;
    const key = op();
    const saved = await policies.save(key, change);
    expect(await policies.save(key, change)).toEqual(saved);
    expect(saved).toMatchObject({ start: 'auto', version: policy.version + 1 });
    await expect(policies.save(op(), change)).rejects.toMatchObject({ code: 'INVALID', reason: 'stale_version' });
    expect((await work.request(id)).status.start).toBe('itself');
  });
}

export function proposalsContract({ connect, op }: Fixture) {
  it('lists the pending proposals with their ticket, to the product owner only', async () => {
    const { proposals } = await connect('owner');
    const listed = await proposals.list();
    expect(listed.filter(item => item.status === 'pending').length).toBeGreaterThanOrEqual(2);
    expect(listed[0]).toMatchObject({ status: 'pending', ticket: { module: expect.any(String) }, accept: { offered: true } });
    for (const role of ['requester', 'viewer'] as const) {
      await expect((await connect(role)).proposals.list()).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    }
  });

  it('accepts a proposal as a request, once, into its own or another project', async () => {
    const { proposals, work } = await connect('owner');
    const [first, second] = await proposals.list();
    const key = op();
    const accepted = await proposals.accept(key, first!.id);
    expect(accepted).toMatchObject({ status: 'accepted', workItem: { id: expect.any(String) }, accept: { offered: false } });
    expect(await proposals.accept(key, first!.id)).toEqual(accepted);
    expect((await work.request(accepted.workItem!.id)).title).toBe(first!.title);
    const other = (await work.projectAreas()).find(project => project.projectId !== second!.projectId)!;
    await expect(proposals.accept(op(), second!.id, crypto.randomUUID()))
      .rejects.toMatchObject({ code: 'INVALID', reason: 'not_offered' });
    expect(await proposals.accept(op(), second!.id, other.projectId)).toMatchObject({ status: 'accepted', projectId: other.projectId });
  });

  it('declines a proposal for good and refuses deciding it again', async () => {
    const { proposals } = await connect('owner');
    const [first] = await proposals.list();
    expect(await proposals.decline(op(), first!.id, 'Not now')).toMatchObject({ status: 'declined', decline: { offered: false } });
    await expect(proposals.accept(op(), first!.id))
      .rejects.toMatchObject({ code: 'INVALID', reason: 'not_offered', message: 'It is decided already.' });
    await expect(proposals.retry(op(), first!.id)).rejects.toMatchObject({ code: 'INVALID', reason: 'not_offered' });
    await expect(proposals.decline(op(), crypto.randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
}
