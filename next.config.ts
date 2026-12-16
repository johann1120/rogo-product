import { readConfig } from './src/platform/connection/config';

import type { NextConfig } from 'next';

readConfig();

const config: NextConfig = {
  devIndicators: false,
  logging: { serverFunctions: false },
  serverExternalPackages: ['undici'],
  experimental: {
    extensionAlias: { '.js': ['.js', '.ts'] },
    serverActions: { bodySizeLimit: '2100kb' },
  },
};

export default config;
