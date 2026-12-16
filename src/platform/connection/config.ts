export type CoreConfig = {
  data: 'core';
  origin: string;
  cert: string;
  key: string;
  ca: string;
  tokenFile?: string;
};

export function readConfig(env: Record<string, string | undefined> = process.env): CoreConfig | { data: 'sample' } {
  const tokenFile = env.CORE_LOCAL_TOKEN_FILE?.trim();
  if (tokenFile && env.NODE_ENV === 'production') throw new Error('CORE_LOCAL_TOKEN_FILE is for local use only.');
  const data = env.PRODUCT_DATA?.trim() || 'sample';
  if (data === 'sample') return { data };
  if (data !== 'core') throw new Error('PRODUCT_DATA must be sample or core.');
  function required(key: string) {
    const value = env[key]?.trim();
    if (!value) throw new Error(key + ' is required with PRODUCT_DATA=core.');
    return value;
  }
  const value = required('CORE_API_URL');
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/') {
    throw new Error('CORE_API_URL must be an HTTPS origin.');
  }
  return {
    data, origin: url.origin, cert: required('CORE_CLIENT_CERT_FILE'),
    key: required('CORE_CLIENT_KEY_FILE'), ca: required('CORE_CA_FILE'),
    ...(tokenFile && { tokenFile }),
  };
}
