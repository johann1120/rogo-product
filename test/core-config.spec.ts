import { expect, it } from 'vitest';
import { readConfig } from '@/platform/connection/config';

const env = {
  PRODUCT_DATA: 'core',
  CORE_API_URL: 'https://localhost:19313/',
  CORE_CLIENT_CERT_FILE: 'cert.pem',
  CORE_CLIENT_KEY_FILE: 'key.pem',
  CORE_CA_FILE: 'ca.pem',
};

it('starts on sample unless Core is selected', () => {
  expect(readConfig({})).toEqual({ data: 'sample' });
  expect(() => readConfig({ PRODUCT_DATA: 'typo' })).toThrow('PRODUCT_DATA');
  expect(readConfig(env)).toEqual({
    data: 'core', origin: 'https://localhost:19313', cert: 'cert.pem', key: 'key.pem', ca: 'ca.pem',
  });
});

it.each(Object.keys(env).slice(1))('names a missing %s', key => {
  expect(() => readConfig({ ...env, [key]: ' ' })).toThrow(key);
});

it.each(['bad', 'http://core', 'https://core/api', 'https://user@core', 'https://core?secret', 'https://core#fragment'])('refuses %s as a Core origin', CORE_API_URL => {
  expect(() => readConfig({ ...env, CORE_API_URL })).toThrow('CORE_API_URL');
});

it('only allows a token file outside production, even on sample', () => {
  const local = { CORE_LOCAL_TOKEN_FILE: 'person.jwt' };
  expect(readConfig({ ...env, ...local })).toMatchObject({ tokenFile: 'person.jwt' });
  for (const settings of [{}, env]) {
    expect(() => readConfig({ ...settings, ...local, NODE_ENV: 'production' })).toThrow('CORE_LOCAL_TOKEN_FILE');
  }
});
