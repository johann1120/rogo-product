import { expect, it } from 'vitest';
import { conversationDefaults, defaults } from '../src/domains/work-items/core/ports/settings';
import { cookieLayout, cookieSettings } from '../src/domains/work-items/infrastructure/cookie-settings';
const store = new Map<string, { value: string }>();
const storage = async () => ({
  get: (key: string) => store.get(key),
  set: (key: string, value: string) => store.set(key, { value }),
});

it('falls back safely on an unreadable store or corrupt cookie', async () => {
  const broken = cookieSettings(async () => { throw new Error('Unavailable'); }, 'x', 'y', []);
  expect(await broken.read()).toEqual(defaults);
  await expect(broken.save(defaults)).rejects.toThrow('Unavailable');
  for (const value of ['{', '[]', 'null',
    JSON.stringify({ ...defaults, who: 'Mine', areas: [3] }), JSON.stringify({ ...defaults, density: 'Tight' }), JSON.stringify({ ...defaults, show: ['waiting'] })]) {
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

it('ignores a stored grouping', async () => {
  const value = JSON.stringify({ ...defaults, view: 'Line', grouping: 'Kind' });
  const settings = cookieSettings(async () => ({ get: () => ({ value }), set: () => {} }), 'x', 'y', []);
  expect(await settings.read()).toEqual({ ...defaults, view: 'Line' });
});

it('reads a missing density as Comfortable', async () => {
  const older = Object.fromEntries(Object.entries(defaults).filter(([key]) => key !== 'density'));
  const settings = cookieSettings(async () => ({ get: () => ({ value: JSON.stringify({ ...older, view: 'Line' }) }), set: () => {} }), 'x', 'y', []);
  expect(await settings.read()).toEqual({ ...defaults, view: 'Line' });
});

it('falls back to the default layout on a corrupt cookie and refuses an unknown one', async () => {
  for (const value of ['{', JSON.stringify({ placement: 'Window' }), JSON.stringify({ ...conversationDefaults, panels: { nav: {}, dock: {} } })]) {
    expect(await cookieLayout(async () => ({ get: () => ({ value }), set: () => {} }), 'x').read()).toEqual(conversationDefaults);
  }
  await expect(cookieLayout(storage, 'x').save({ ...conversationDefaults, placement: 'Window' as 'Bar' }))
    .rejects.toThrow('Invalid settings');
});
