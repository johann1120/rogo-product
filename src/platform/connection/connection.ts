import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { Agent, fetch as send, type RequestInit as TransportInit } from 'undici';
import { createSiteApi, type SiteApi, type SiteApiOptions, type SiteRouteName } from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { CoreConfig } from './config';
import { coreError } from './errors';

type RecordCall = (entry: { route: SiteRouteName; status: number; correlationId: string | null }) => void;
type Options = { fetch?: typeof fetch; timeoutMs?: number; log?: RecordCall };
const assertion = 'cf-access-jwt-assertion';
const routes = new AsyncLocalStorage<SiteRouteName>();
const pools = new Map<string, Promise<Agent>>();

async function transport(config: CoreConfig): Promise<typeof fetch> {
  const paths = [config.cert, config.key, config.ca] as const;
  const name = JSON.stringify(paths);
  let pool = pools.get(name);
  if (!pool) {
    pool = Promise.all(paths.map(path => readFile(path)))
      .then(([cert, key, ca]) => new Agent({ connect: { cert, key, ca } }))
      .catch(error => {
        pools.delete(name);
        throw error;
      });
    pools.set(name, pool);
  }
  const dispatcher = await pool;
  return (input, init) => send(String(input), { ...init as TransportInit, dispatcher }) as unknown as Promise<Response>;
}

export async function connection(config: CoreConfig, incoming: Pick<Headers, 'get'>, options: Options = {}) {
  try {
    const token = incoming.get(assertion)?.trim() ||
      (config.tokenFile && (await readFile(config.tokenFile, 'utf8')).trim());
    if (!token) throw new SiteError('NOT_ALLOWED');
    const request = options.fetch ?? await transport(config);
    const log = options.log ?? console.info;
    const base = { baseUrl: config.origin, headers: () => ({ [assertion]: token }) };
    function sender(stream: boolean): typeof fetch {
      return async (input, init) => {
        const route = stream ? 'events' : routes.getStore();
        if (!route) throw new Error('Missing Core route');
        let response: Response | undefined;
        try {
          let signal = init?.signal;
          if (!stream) {
            const timeout = AbortSignal.timeout(options.timeoutMs ?? 15000);
            signal = signal ? AbortSignal.any([signal, timeout]) : timeout;
          }
          response = await request(input, { ...init, signal, redirect: 'error', cache: 'no-store' });
          return response;
        } finally {
          log({ route, status: response?.status ?? 0, correlationId: response?.headers.get('x-correlation-id') ?? null });
        }
      };
    }
    const api = createSiteApi({ ...base, fetch: sender(false) });
    const stream: SiteApiOptions = { ...base, fetch: sender(true) };
    const run = <T>(route: SiteRouteName, work: () => Promise<T>) =>
      routes.run(route, work).catch(error => { throw coreError(error); });
    const call: SiteApi['call'] = (route, input) => run(route, () => api.call(route, input));
    const upload: SiteApi['upload'] = input => run('addFile', () => api.upload(input));
    const download: SiteApi['download'] = input => run('file', () => api.download(input));
    const downloadThreadFile: SiteApi['downloadThreadFile'] = input => run('threadFile', () => api.downloadThreadFile(input));
    const uploadToConversation: SiteApi['uploadToConversation'] = input =>
      run('uploadConversationFile', () => api.uploadToConversation(input));
    return { call, upload, uploadToConversation, download, downloadThreadFile, stream };
  } catch (error) {
    throw coreError(error);
  }
}
