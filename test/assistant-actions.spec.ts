import { afterEach, expect, it, vi } from 'vitest';
import { current, earlier, files, history, respond, saveLayout, upload } from '@/app/assistant-actions';
import { find, since, status } from '@/app/conversation-lookup';
import { GET } from '@/app/[place]/conversations/[id]/[file]/route';
import { resetSample } from '@/app/sample-state';

const jar = new Map<string, { value: string }>();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => jar.get(name), set: (name: string, value: string) => jar.set(name, { value }) }),
}));

afterEach(() => { vi.unstubAllEnvs(); resetSample(); jar.clear(); });

it('validates the commands and only serves private files to the participant', async () => {
  const key = 'visuals';
  const id = (await current(key)).value!.id;
  expect((await history(key, id, -1)).error?.code).toBe('INVALID');
  expect((await respond(key, 'op', id, 'send', ' ')).error?.code).toBe('INVALID');
  expect((await respond(key, 'op', id, 'send', 'Hi', [{ kind: 'area', id: ' ' }])).error?.code).toBe('INVALID');
  expect((await earlier(key, 'not a cursor!')).error?.code).toBe('INVALID');
  await respond(key, 'send', id, 'send', 'Make it fit');
  await history(key, id, 0);
  const question = (await history(key, id, 0)).value!.events.at(-1)!.question!;
  expect((await respond(key, 'missing', id, 'answer', { questionId: question.id, answers: [] })).error?.code).toBe('INVALID');
  expect((await respond(key, 'invalid', id, 'answer', 'Just the rate')).error?.code).toBe('INVALID');
  await respond(key, 'choice', id, 'answer', {
    questionId: question.id,
    answers: question.questions.map(item => item.choices.length ? { questionId: item.id, choiceId: item.choices[0]!.id }
      : { questionId: item.id, text: 'On my phone' }),
  });
  await history(key, id, 0);
  const get = () => GET(new Request('http://localhost'), { params: Promise.resolve({ id, place: key, file: 'after' }) });
  const image = await get();
  expect(image.status).toBe(200);
  expect(image.headers.get('cache-control')).toContain('no-store');
  expect(await image.text()).toContain('4.25%');
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', 'owner');
  expect((await get()).status).toBe(404);
});

it('uploads only allowed files and lists what the agent made', async () => {
  const key = 'visuals';
  const form = (file: File) => {
    const data = new FormData();
    data.set('file', file);
    return data;
  };
  expect((await upload(key, form(new File(['<p>'], 'page.html', { type: 'text/html' })))).error?.code).toBe('INVALID');
  expect((await upload(key, new FormData())).error?.code).toBe('INVALID');
  const sent = await upload(key, form(new File(['a,b'], 'a.csv', { type: 'text/csv' })));
  expect(sent.value).toMatchObject({ name: 'a.csv', contentType: 'text/csv', bytes: 3 });
  const id = (await current(key)).value!.id;
  expect((await files(key, id)).value).toEqual([]);
  expect((await files(key, ' ')).error?.code).toBe('INVALID');
});

it('finds work, says what is in flight and briefs since yesterday for the conversation', async () => {
  const key = 'visuals';
  const found = (await find(key, 'rate')).value!;
  expect(found.length).toBeGreaterThan(0);
  expect(found[0]!.href).toMatch(/^\/visuals\/work\//);
  expect((await find(key, 'x'.repeat(201))).error?.code).toBe('INVALID');
  expect((await status(key)).value!.length).toBeGreaterThan(0);
  const brief = (await since(key)).value!;
  expect(brief.waiting.every(item => item.status === 'Waiting on you')).toBe(true);
  vi.stubEnv('PRODUCT_SAMPLE_PERSON', 'viewer');
  expect((await find(key, 'rate')).error?.code).toBe('NOT_ALLOWED');
});

it('saves the conversation layout through the place', async () => {
  const key = 'visuals';
  const value = { placement: 'Bar' as const, panels: { nav: { open: false, width: 300 }, dock: { open: true, width: 500 } } };
  expect((await saveLayout(key, value)).error).toBeUndefined();
  expect(JSON.parse([...jar.values()][0]!.value)).toEqual(value);
  expect((await saveLayout(key, { ...value, placement: 'Sideways' as never })).error?.code).toBe('INVALID');
});
