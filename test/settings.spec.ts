import { expect, it } from 'vitest';
import { defaults } from '../src/domains/work-items/core/ports/settings';
import { cookieSettings } from '../src/domains/work-items/infrastructure/cookie-settings';
const store = new Map<string, { value: string }>();
const storage = async () => ({
  get: (key: string) => store.get(key),
  set: (key: string, value: string) => store.set(key, { value }),
});

it('falls back safely on an unreadable store or corrupt cookie', async () => {
  const broken = cookieSettings(async () => { throw new Error('Unavailable'); }, 'x', 'y', []);
  expect(await broken.read()).toEqual(defaults);
  await expect(broken.save(defaults)).rejects.toThrow('Unavailable');
  for (const value of ['{', '[]', 'null', JSON.stringify({ ...defaults, grouping: 'constructor' }),
    JSON.stringify({ ...defaults, who: 'Mine', areas: [3] })]) {
    const settings = cookieSettings(async () => ({ get: () => ({ value }), set: () => {} }), 'x', 'y', []);
    expect(await settings.read()).toEqual(defaults);
  }
});

it('refuses invalid writes', async () => {
  await expect(cookieSettings(storage, 'a', 'b', []).save({ ...defaults, view: 'Other' as 'Line' }))
    .rejects.toThrow('Invalid settings');
});

it('writes only validated presentation choices into an HTTP-only cookie', async () => {
  const saved: unknown[][] = [];
  const settings = cookieSettings(async () => ({
    get: () => undefined,
    set: (...args) => { saved.push(args); },
  }), 'p2', 'visuals', []);
  const input = { ...defaults, actor: 'another-person' };
  await settings.save(input);
  expect(saved).toEqual([[expect.any(String), expect.any(String),
    expect.objectContaining({ httpOnly: true, sameSite: 'lax' })]]);
  expect(JSON.parse(String(saved[0]![1]))).toEqual(defaults);
});

it('drops selected areas that disappeared since the last save', async () => {
  const choices = { ...defaults, areas: ['a', 'b', 'none'] };
  await cookieSettings(storage, '1', 'x', [{ id: 'a' }, { id: 'b' }]).save(choices);
  expect(await cookieSettings(storage, '1', 'x', [{ id: 'a' }]).read()).toEqual({ ...choices, areas: ['a', 'none'] });
});
