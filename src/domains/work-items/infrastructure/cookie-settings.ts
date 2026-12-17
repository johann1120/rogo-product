import { SiteError } from '@/shared/primitives/errors';
import type { Area } from '../../areas/core/ports/areas';
import { conversationDefaults, defaults, type Layout, type Settings } from '../core/ports/settings';
import { validateLayout, validateSettings } from '../core/services/settings';

type Storage = {
  get(key: string): { value: string } | undefined;
  set(key: string, value: string, options: { httpOnly: boolean; sameSite: 'lax'; path: string; maxAge: number }): void;
};

export function cookieSettings(
  storage: () => Promise<Storage>, personId: string, placeId: string, areas: Pick<Area, 'id'>[],
): Settings {
  const key = 'work-' + encodeURIComponent(JSON.stringify([personId, placeId]));
  return {
    async read() {
      try {
        const stored = (await storage()).get(key);
        return stored ? validateSettings(JSON.parse(stored.value), areas) : defaults;
      } catch {
        return defaults;
      }
    },
    async save(input) {
      const value = JSON.stringify(validateSettings(input, areas));
      try {
        (await storage()).set(key, value, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
      } catch (cause) {
        throw new SiteError('UNAVAILABLE', 'Unavailable', undefined, undefined, cause);
      }
    },
  };
}

export function cookieLayout(storage: () => Promise<Storage>, personId: string): Layout {
  const key = 'conversation-' + encodeURIComponent(personId);
  return {
    async read() {
      try {
        const stored = (await storage()).get(key);
        return stored ? validateLayout(JSON.parse(stored.value)) : structuredClone(conversationDefaults);
      } catch {
        return structuredClone(conversationDefaults);
      }
    },
    async save(input) {
      const value = JSON.stringify(validateLayout(input));
      try {
        (await storage()).set(key, value, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
      } catch (cause) {
        throw new SiteError('UNAVAILABLE', 'Unavailable', undefined, undefined, cause);
      }
    },
  };
}
