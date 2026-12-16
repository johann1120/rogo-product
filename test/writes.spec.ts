import { beforeEach, expect, it } from 'vitest';
import { attach, create, note, similar } from '@/app/work-actions';
import { resolvePlace } from '@/app/resolve';
import { resetSample } from '@/app/sample-state';
import { GET } from '@/app/[place]/work/[id]/files/[file]/route';
import { sampleIdentity } from '@/platform/authentication/sample';
import { answers } from './contracts/intake';
import { request, draft } from './sample-fixture';
import { upload } from './contracts/writes';

beforeEach(resetSample);

it('validates server inputs and serves only the original file uncached', async () => {
  const key = 'visuals';
  const id = 'RQ-128';
  for (const result of [
    await create(key, 'a', { ...draft, kind: 'Bug' }), await create(key, 'a', { ...draft, areas: ['bad'] }),
    await note(key, id, 'a', ' '), await similar(key, 'studio', ''), await attach(key, id, 'a', new File([], 'no.txt')),
  ]) expect(result.error?.code).toBe('INVALID');
  const file = (await attach(key, id, 'op', new File(['Rate'], 'card.txt', { type: 'text/plain' }))).value!.id;
  const read = (place: string) => GET(new Request('http://localhost'), { params: Promise.resolve({ id, file, place }) });
  const response = await read(key);
  expect(await response.text()).toBe('Rate');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect((await read('visuals~mobile')).status).toBe(404);
  resetSample();
  expect((await read(key)).status).toBe(404);
});

it('clears the same wait and notice for both eligible people', async () => {
  const requester = await resolvePlace('visuals', sampleIdentity());
  const owner = await resolvePlace('visuals~studio', sampleIdentity('owner'));
  const status = async (source: typeof requester) => (await source.work.list()).rows.find(row => row.id === request)!.status;
  for (const source of [requester, owner]) expect((await status(source)).waitingOn).toBe('you');
  await owner.intake.answer(request, answers((await owner.intake.read(request))!));
  for (const source of [requester, owner]) {
    expect((await status(source)).waitingOn).toBeNull();
    expect((await source.progress.workflows(request))[0]?.status.label).toBe('Intake');
  }
});

it('binds sample receipts to one operation, caller, place, target and file content', async () => {
  const { writes } = await resolvePlace();
  const id = await writes.create('first', draft);
  await writes.note('second', id, 'Please include fees');
  await writes.attach('third', id, upload);
  for (const action of [
    () => writes.note('first', id, 'Wrong command'),
    async () => (await resolvePlace('visuals', sampleIdentity('owner'))).writes.create('first', draft),
    async () => (await resolvePlace('visuals~studio')).writes.create('first', draft),
    () => writes.note('second', 'RQ-128', 'Please include fees'),
    () => writes.attach('third', id, { ...upload, data: new Uint8Array([66]) }),
  ]) await expect(action()).rejects.toMatchObject({ code: 'INVALID' });
});
