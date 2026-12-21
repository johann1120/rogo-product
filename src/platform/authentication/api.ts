import type { SiteApi } from '@/shared/core-api';
import type { CurrentPerson } from './current-person';

export function apiPerson(call: SiteApi['call']): CurrentPerson {
  return {
    async current() {
      const { data } = await call('me');
      return { ...data, places: data.places.map(({ productId, name, role, can }) => ({
        productId, name, role, can: { ...can, canControlWork: can.canControlWork ?? false },
      })),
        lastPlace: data.lastPlace && { productId: data.lastPlace.productId } };
    },
    async remember({ productId }) {
      await call('rememberPlace', { body: { productId, projectId: null } });
    },
  };
}
