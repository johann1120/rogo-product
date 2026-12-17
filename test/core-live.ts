import { deliverySequence } from './contracts/delivery';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readConfig } from '@/platform/connection/config';
import { connection } from '@/platform/connection/connection';
import { corePlace } from '@/app/core-place';
import type { Fixture, Ids } from './contracts/fixture';
import { personContract } from './contracts/person';
import { areasContract, areaWritesContract } from './contracts/areas';
import { progressContract } from './contracts/progress';
import { settingsContract } from './contracts/settings';
import { workContract } from './contracts/work';
import { writeContract } from './contracts/writes';
import { eventsContract } from './contracts/events';
import { intakeContract } from './contracts/intake';
import { assistantContract } from './contracts/assistant';

const config = readConfig();
if (config.data !== 'core' || new URL(config.origin).hostname !== '127.0.0.1') {
  throw new Error('Run the local Core site and use its loopback Product settings.');
}
const dir = dirname(config.cert);

function control(command: 'ids' | 'progress' | 'complete' | 'merge' | 'reset' | 'emit' | 'revoke'): Promise<Ids> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(join(dir, 'control.sock'), () => socket.write(command));
    socket.setTimeout(25000, () => socket.destroy(new Error('Local site did not respond')));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', chunk => { data += chunk; });
    socket.on('error', reject);
    socket.once('end', () => {
      try {
        const result = JSON.parse(data);
        if (!result.product || !result.waiting) throw new Error('Local fixture failed');
        resolve(result);
      } catch (error) {
        reject(error);
      }
    });
  });
}

const ids = await control('ids');
const fixture: Fixture = {
  ids, op: () => crypto.randomUUID(),
  async reset() { Object.assign(ids, await control('reset')); },
  async emit() { await control('emit'); },
  async revoke() { await control('revoke'); },
  async connect(role = 'requester', productId = ids.product) {
    const api = await connection({ ...config, tokenFile: join(dir, role + '.jwt') }, new Headers(), { log: () => undefined });
    return corePlace(api, productId);
  },
};
beforeEach(fixture.reset);
for (const [name, contract] of Object.entries({
  personContract, areasContract, progressContract, settingsContract, workContract, writeContract,
  areaWritesContract, eventsContract, intakeContract, assistantContract,
})) describe(name, () => contract(fixture));

it('proposes, creates and undoes a two-part request as a requester', async () => {
  const { assistant, work } = await fixture.connect('requester');
  const before = new Set((await work.list()).rows.map(row => row.id));
  const op = fixture.op;
  const thread = await assistant.open(op(), { kind: 'product', id: ids.product });
  await assistant.send(op(), thread.id, 'Calculate monthly totals, then let me download the statement.');
  const events = async () => (await assistant.events(thread.id, 0)).events;
  const proposal = async () => (await events()).find(turn => turn.proposal)?.proposal;
  await expect.poll(proposal, { timeout: 6000 }).toBeDefined();
  const card = (await proposal())!;
  expect(card.parts).toEqual([
    { title: 'Calculate monthly totals', waitsFor: [] },
    { title: 'Download a statement', waitsFor: ['Calculate monthly totals'] },
  ]);
  expect((await work.list()).rows.every(row => before.has(row.id))).toBe(true);
  await assistant.accept(op(), thread.id, card.id);
  await expect.poll(async () => (await events()).some(turn => turn.undoable === card.id), { timeout: 6000 }).toBe(true);
  const added = (await work.list()).rows.filter(row => !before.has(row.id));
  expect(added).toHaveLength(1);
  const parts = added[0]!.status.parts!;
  expect(parts).toHaveLength(2);
  expect(parts.find(part => part.waitsFor.length)?.waitsFor).toEqual([added[0]!.id]);
  await assistant.undo(op(), thread.id, card.id);
  expect((await events()).some(turn => turn.decision?.outcome === 'undone')).toBe(true);
  await assistant.close(op(), thread.id);
});

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model reads the guide and proposes ordered work', async () => {
  const { assistant, work } = await fixture.connect('requester');
  const before = new Set((await work.list()).rows.map(row => row.id));
  const thread = await assistant.open(fixture.op(), { kind: 'product', id: ids.product });
  const events = async () => (await assistant.events(thread.id, 0)).events;
  try {
    await assistant.send(fixture.op(), thread.id, 'Please name both repositories listed in your guide. Reply with just their names.');
    const answer = async () => (await events()).filter(turn => turn.message?.author === 'Agent').map(turn => turn.message?.text).join(' ');
    await expect.poll(answer, { timeout: 60000, interval: 1000 }).toContain('sample-repo');
    await expect.poll(answer, { timeout: 6000 }).toMatch(/\bdisplay\b/i);
    expect(await answer()).not.toContain(ids.product);
    await assistant.send(fixture.op(), thread.id, [
      'Use product_work_create to propose one new request titled Export monthly statements in Cards.',
      'Use two parts in distinct repositories. First Calculate monthly totals in the arithmetic repository.',
      'Then Download a statement in the other repository, dependent on the totals being merged.',
      'Use those exact part titles. Sum the selected month and download a CSV of the totals. This is a separate request from any existing examples.',
    ].join(' '));
    await expect.poll(async () => (await events()).some(turn => turn.proposal), { timeout: 150000, interval: 1000 }).toBe(true);
    const turns = await events();
    const card = turns.find(turn => turn.proposal)!.proposal!;
    expect(card.parts).toEqual([
      { title: 'Calculate monthly totals', waitsFor: [] },
      { title: 'Download a statement', waitsFor: ['Calculate monthly totals'] },
    ]);
    expect((await work.list()).rows.every(row => before.has(row.id))).toBe(true);
    await assistant.accept(fixture.op(), thread.id, card.id);
    const added = async () => (await work.list()).rows.filter(row => !before.has(row.id));
    await expect.poll(added, { timeout: 10000 }).toHaveLength(1);
    const [request] = await added();
    expect(request!.status.parts).toHaveLength(2);
    expect(request!.status.parts!.find(part => part.waitsFor.length)?.waitsFor).toEqual([request!.id]);
    console.info(JSON.stringify({ conversation: thread.id, request: request!.id, parts: card.parts }));
  } finally {
    await assistant.close(fixture.op(), thread.id);
  }
}, 240000);

it('keeps the next part waiting until Core sees the merge', async () => {
  const { work } = await fixture.connect('requester');
  const status = async () => (await work.request(ids.multipart)).status;
  const waits = async () => (await status()).parts?.flatMap(part => part.waitsFor);
  expect(await waits()).toEqual([ids.multipart]);
  await control('complete');
  expect(await waits()).toEqual([ids.multipart]);
  const waiting = await status();
  await control('merge');
  await expect.poll(waits).toEqual([]);
  expect(waiting.summary).toContain("Calculate monthly totals to be merged");
  expect((await status()).summary).not.toBe(waiting.summary);
});

it('edits a grouped request without replacing delivery part titles', async () => {
  const { work, writes } = await fixture.connect('requester');
  const original = await work.request(ids.multipart);
  expect(original.version).toBeTruthy();
  const body = { title: 'Export all statements', text: 'Export as a CSV file.', areas: [ids.destination], version: original.version! };
  const competing = await Promise.allSettled([writes.edit(fixture.op(), original.id, body),
    writes.edit(fixture.op(), original.id, { ...body, title: 'Export this month' })]);
  expect(competing.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(competing.find(result => result.status === 'rejected')).toMatchObject({ reason: { reason: 'stale_version' } });
  const saved = await work.request(original.id);
  expect(saved.areas).toEqual(body.areas);
  expect(saved.status.parts?.map(part => part.title)).toEqual(original.status.parts?.map(part => part.title));
  await control('complete');
  await expect(writes.edit(fixture.op(), original.id, { ...body, version: saved.version! })).rejects.toMatchObject({ code: 'INVALID' });
});

it('shows the Delivery sequence to all three Core roles', async () => {
  await control('progress');
  await deliverySequence(fixture, { parallel: ids.activeMatch, correction: ids.pastMatch, missing: ids.nearby, done: ids.request });
}, 45000);

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model draws a UI comparison', async () => {
  const { assistant } = await fixture.connect('requester');
  const thread = await assistant.open(fixture.op(), {kind:'product',id:ids.product});
  try {
    await assistant.send(fixture.op(), thread.id, 'Show a visual comparison for a UI change. The current Orders header has the title Orders and a Search box. Add an Export CSV button beside Search. Show the before and after screens only. Do not create a request yet.');
    const drawing = async () => (await assistant.events(thread.id, 0)).events.find(turn => turn.comparison)?.comparison;
    await expect.poll(drawing, {timeout: 90000, interval: 1000}).toBeDefined();
    const view = await drawing();
    expect(view!.before.length).toBeGreaterThan(0);
    expect(view!.after.flatMap(region => region.items).some(item => /export/i.test(item.label))).toBe(true);
  } finally {
    await assistant.close(fixture.op(),thread.id);
  }
}, 120000);
