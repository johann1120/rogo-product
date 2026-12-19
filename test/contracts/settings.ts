import { expect, it } from 'vitest';
import type { Fixture } from './fixture';
import { conversationDefaults, defaults, type ConversationSettings, type ListSettings } from '@/domains/work-items/core/ports/settings';

export function settingsContract({ ids, connect }: Fixture<'settings'>) {
  it('remembers settings for one person and place and drops unknown areas', async () => {
    const saved: ListSettings = { areas: [ids.area, 'none'], who: 'Mine', view: 'Line', density: 'Condensed', show: ['flight', 'open'] };
    await (await connect()).settings.save({ ...saved, areas: [...saved.areas, ids.missing] });
    expect(await (await connect()).settings.read()).toEqual(saved);
    expect(await (await connect('owner')).settings.read()).toEqual(defaults);
  });
}

export function layoutContract({ connect }: Fixture<'layout'>) {
  it('remembers the conversation layout for one person and refuses a placement or width it does not know', async () => {
    expect(await (await connect()).layout.read()).toEqual(conversationDefaults);
    const saved: ConversationSettings = {
      placement: 'Bar', panels: { nav: { open: false, width: 240 }, dock: { open: true, width: 520 } },
    };
    await (await connect()).layout.save(saved);
    expect(await (await connect()).layout.read()).toEqual(saved);
    expect(await (await connect('owner')).layout.read()).toEqual(conversationDefaults);
    const { layout } = await connect();
    await expect(layout.save({ ...saved, placement: 'Window' as 'Bar' })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(layout.save({ ...saved, panels: { ...saved.panels, dock: { open: true, width: 10 } } }))
      .rejects.toMatchObject({ code: 'INVALID' });
    expect(await layout.read()).toEqual(saved);
  });

  it('remembers the answer length and refuses one it does not know', async () => {
    const { layout } = await connect();
    const saved: ConversationSettings = { ...conversationDefaults, reply: 'Short' };
    await layout.save(saved);
    expect(await (await connect()).layout.read()).toEqual(saved);
    await expect(layout.save({ ...saved, reply: 'Tiny' as 'Short' })).rejects.toMatchObject({ code: 'INVALID' });
    await layout.save({ ...saved, reply: 'Detailed' });
    expect(await (await connect()).layout.read()).toEqual({ ...saved, reply: 'Detailed' });
  });

  it('remembers where the conversation window was and refuses a window it cannot place', async () => {
    const { layout } = await connect();
    const saved: ConversationSettings = { ...conversationDefaults, window: { width: 480, height: 760, left: -1200, top: 40 } };
    await layout.save(saved);
    expect(await (await connect()).layout.read()).toEqual(saved);
    await expect(layout.save({ ...saved, window: { width: 20, height: 760, left: 0, top: 0 } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(layout.save({ ...saved, window: { width: 480.5, height: 760, left: 0, top: 0 } })).rejects.toMatchObject({ code: 'INVALID' });
    expect(await layout.read()).toEqual(saved);
  });
}
