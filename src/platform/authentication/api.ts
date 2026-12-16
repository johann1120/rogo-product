import type { SiteApi } from '@/shared/core-api';
import type { CurrentPerson } from './current-person';

export function apiPerson(call: SiteApi['call']): CurrentPerson {
  return {
    async current() {
      return (await call('me')).data;
    },
    async remember({ productId, projectId }) {
      await call('rememberPlace', { body: { productId, projectId } });
    },
  };
}
