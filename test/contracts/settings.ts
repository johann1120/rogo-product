import { expect, it } from 'vitest';
import type { Fixture } from './fixture';
import { defaults, type ListSettings } from '@/domains/work-items/core/ports/settings';

export function settingsContract({ ids, connect }: Fixture<'settings'>) {
  it('remembers settings for one person and place and drops unknown areas', async () => {
    const saved: ListSettings = { areas: [ids.area, 'none'], who: 'Mine', grouping: 'Kind', view: 'Line' };
    await (await connect()).settings.save({ ...saved, areas: [...saved.areas, ids.missing] });
    expect(await (await connect()).settings.read()).toEqual(saved);
    expect(await (await connect('owner')).settings.read()).toEqual(defaults);
    expect(await (await connect('requester', ids.project)).settings.read()).toEqual(defaults);
  });
}
