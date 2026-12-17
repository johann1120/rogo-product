import { createHash, timingSafeEqual } from 'node:crypto';
import { readConfig, type CoreConfig } from './config';
import { connection } from './connection';
import { SiteError } from '@/shared/primitives/errors';

type Environment = Record<string, string | undefined>;
type Host = { config: CoreConfig; origin: string; name: string };

export function hostFor(headers: Pick<Headers, 'get'>, env: Environment = process.env): Host | undefined {
  const config = readConfig(env);
  if (env.PRODUCT_HOSTED !== '1' && !env.PRODUCT_HOST && !(env.NODE_ENV === 'production' && config.data === 'core')) return;
  const host = env.PRODUCT_HOST;
  const name = env.PRODUCT_CUSTOMER;
  if (!host || !name || config.data !== 'core' || config.tokenFile ||
      !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(host) || headers.get('host') !== host ||
      [headers.get('x-forwarded-host'), headers.get('x-original-host')].some(value => value !== null && value !== host) ||
      (headers.get('x-forwarded-proto') ?? 'https') !== 'https') throw new SiteError('NOT_ALLOWED');
  return { config, origin: 'https://' + host, name };
}

export function sessionProof(origin: string, assertion: string) {
  return createHash('sha256').update('rogo-product-write\0').update(origin).update('\0').update(assertion).digest('base64url');
}

export async function authorizeSite(request: Request, host: Host, connect = connection) {
  const { headers, method } = request;
  const assertion = headers.get('cf-access-jwt-assertion')?.trim();
  if (!assertion) throw new SiteError('NOT_ALLOWED');
  const proof = sessionProof(host.origin, assertion);
  if (method !== 'GET' && method !== 'HEAD') {
    const supplied = Buffer.from(headers.get('x-rogo-write') ?? '');
    if (headers.get('origin') !== host.origin || supplied.length !== proof.length ||
      !timingSafeEqual(Buffer.from(proof), supplied)) throw new SiteError('NOT_ALLOWED');
  }
  const client = await connect(host.config, headers, { timeoutMs: 5000 });
  const { data } = await client.call('me');
  if (data.site.name !== host.name || new URL(data.site.link).origin !== host.origin ||
    !data.places.some(place => place.role)) throw new SiteError('NOT_ALLOWED');
  return proof;
}
