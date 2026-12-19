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
  ids, scripted: false, op: () => crypto.randomUUID(),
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

it.skipIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('proposes, creates and undoes a two-part request as a requester', async () => {
  const { assistant, work } = await fixture.connect('requester');
  const before = new Set((await work.list()).rows.map(row => row.id));
  const op = fixture.op;
  const thread = await assistant.current();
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
});

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model reads the guide and proposes work that Rogo places', async () => {
  const { assistant, work } = await fixture.connect('requester');
  const before = new Set((await work.list()).rows.map(row => row.id));
  const thread = await assistant.current();
  const events = async () => (await assistant.events(thread.id, 0)).events;
  await assistant.send(fixture.op(), thread.id, 'Please name both repositories listed in your guide. Reply with just their names.');
  const answer = async () => (await events()).filter(turn => turn.message?.author === 'Agent').map(turn => turn.message?.text).join(' ');
  await expect.poll(answer, { timeout: 60000, interval: 1000 }).toContain('sample-repo');
  await expect.poll(answer, { timeout: 6000 }).toMatch(/\bdisplay\b/i);
  expect(await answer()).not.toContain(ids.product);
  await assistant.send(fixture.op(), thread.id, 'Propose a new request titled Export monthly statements in Cards: sum the selected month and download a CSV of the totals. This is separate from any existing examples. Propose it now without asking me anything.');
  const proposal = async () => (await events()).find(turn => turn.proposal)?.proposal;
  await expect.poll(proposal, { timeout: 150000, interval: 1000 }).toBeDefined();
  const card = (await proposal())!;
  expect(card.summary).toMatch(/monthly statements/i);
  expect((await work.list()).rows.every(row => before.has(row.id))).toBe(true);
  await assistant.accept(fixture.op(), thread.id, card.id);
  const added = async () => (await work.list()).rows.filter(row => !before.has(row.id));
  await expect.poll(added, { timeout: 10000 }).toHaveLength(1);
  const [request] = await added();
  expect(request!.title).toMatch(/monthly statements/i);
  expect(request!.status.parts?.length ?? 1).toBe(card.parts?.length ?? 1);
  console.info(JSON.stringify({ conversation: thread.id, request: request!.id, parts: card.parts }));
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

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model sketches a UI change as a comparison', async () => {
  const { assistant } = await fixture.connect('requester');
  const thread = await assistant.current();
  await assistant.send(fixture.op(), thread.id, 'Give me a quick sketch of a UI change. The current Orders header has the title Orders and a Search box. Add an Export CSV button beside Search. Before and after only. Do not create a request yet.');
  const drawing = async () => (await assistant.events(thread.id, 0)).events.find(turn => turn.comparison)?.comparison;
  await expect.poll(drawing, {timeout: 90000, interval: 1000}).toBeDefined();
  const view = await drawing();
  expect(view!.before.length).toBeGreaterThan(0);
  expect(view!.after.flatMap(region => region.items).some(item => /export/i.test(item.label))).toBe(true);
}, 120000);

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model shows a realistic UI change as an HTML mockup', async () => {
  const { assistant } = await fixture.connect('requester');
  const thread = await assistant.start({ kind: 'product', id: ids.product });
  await assistant.send(fixture.op(), thread.id, 'Show me a realistic mockup of a change to our Orders page header. Today the header is a white bar with the title Orders on the left and a Search box on the right; there is no other button. Add an Export CSV button beside Search. That is the whole layout, so draw it from this description. Do not create a request yet.');
  const mockup = async () => (await assistant.events(thread.id, 0)).events.find(turn => turn.mockup)?.mockup;
  await expect.poll(mockup, { timeout: 180000, interval: 1000 }).toBeDefined();
  const shown = (await mockup())!;
  expect(shown.title.length).toBeGreaterThan(0);
  const listed = (await assistant.files(thread.id)).find(file => file.id === shown.fileId);
  expect(listed).toMatchObject({ kind: 'mockup', from: 'agent' });
  const page = new TextDecoder().decode((await assistant.file(thread.id, shown.fileId)).data);
  expect(page).toMatch(/export/i);
  expect(page).not.toMatch(/<script/i);
}, 240000);

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model makes a PDF with a code block', async () => {
  const { assistant } = await fixture.connect('requester');
  const thread = await assistant.start({ kind: 'product', id: ids.product });
  await assistant.send(fixture.op(), thread.id, 'Make a one-page PDF that explains how to list the open requests, with a short shell code block that calls curl. Keep it brief.');
  const file = async () => (await assistant.events(thread.id, 0)).events.find(turn => turn.file)?.file;
  await expect.poll(file, { timeout: 180000, interval: 1000 }).toBeDefined();
  const made = (await file())!;
  expect(made.format).toBe('pdf');
  const pdf = new TextDecoder('latin1').decode((await assistant.file(thread.id, made.id)).data);
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expect(pdf).toMatch(/RobotoMono/);
}, 240000);

it.runIf(process.env['SITE_LOCAL_REAL_MODEL'] === '1')('real model answers shorter at Short than at Detailed', async () => {
  const { assistant, layout } = await fixture.connect('requester');
  const saved = await layout.read();
  const questions = ['Why would a request wait on me?', 'What does the Delivery sequence of a request show?', 'How do areas group the work?'];
  const lengths = { Short: 0, Detailed: 0 };
  for (const question of questions) {
    for (const reply of ['Short', 'Detailed'] as const) {
      await layout.save({ ...saved, reply });
      const thread = await assistant.start({ kind: 'product', id: ids.product });
      await assistant.send(fixture.op(), thread.id, question);
      const answer = async () => (await assistant.events(thread.id, 0)).events.find(turn => turn.message?.author === 'Agent')?.message?.text;
      await expect.poll(answer, { timeout: 120000, interval: 1000 }).toBeDefined();
      lengths[reply] += (await answer())!.length;
    }
  }
  await layout.save(saved);
  expect(lengths.Short).toBeLessThan(lengths.Detailed);
}, 900000);
