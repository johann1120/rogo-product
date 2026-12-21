import type { SiteApi, SiteRequestControls, SiteWorkPolicy } from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { ControlName, Controls, RequestControls, WorkPolicies, WorkPolicy } from '../../core/ports/controls';

type Place = { productId: string };

const routes = {
  start: 'startRequest', hold: 'holdRequest', resume: 'resumeRequest', cancel: 'cancelRequest', release: 'releaseRequest',
} as const satisfies Record<ControlName, string>;

export function controlsOf(value: SiteRequestControls): Controls {
  const { version, start, hold, resume, cancel, release, held, preview } = value;
  return { version, start, hold, resume, cancel, release, held, preview };
}

function policyOf(value: SiteWorkPolicy): WorkPolicy {
  const { version, accept, start, release, paused } = value;
  return { version, accept, start, release, paused: [...paused] };
}

export function apiControls(call: SiteApi['call'], place: Place): RequestControls {
  const params = { productId: place.productId };
  const query = {};
  return {
    async read(id) {
      const { data } = await call('request', { params: { ...params, id }, query });
      if (!data.controls) throw new SiteError('NOT_ALLOWED');
      return controlsOf(data.controls);
    },
    async act(opId, id, name, version) {
      const { data } = await call(routes[name], { params: { ...params, id }, query, body: { opId, version } });
      return { act: data.act, done: data.done, controls: controlsOf(data.controls) };
    },
  };
}

export function apiPolicies(call: SiteApi['call'], place: Place): WorkPolicies {
  const params = { productId: place.productId };
  return {
    async read() {
      const { data } = await call('workPolicy', { params });
      return policyOf(data);
    },
    async save(opId, change) {
      const { data } = await call('saveWorkPolicy', { params, body: { opId, ...change } });
      return policyOf(data);
    },
  };
}
