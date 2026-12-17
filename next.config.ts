import { siteBuild } from './tools/site-build';
import { readConfig } from './src/platform/connection/config';

import type { NextConfig } from 'next';

readConfig();

const site = siteBuild(process.env.ROGO_CUSTOMER);
const config: NextConfig = {
  webpack(config, { webpack }) {
    config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^@customer\/config$/, site.folder + '/config.ts'));
    return config;
  },
  async headers() {
    return site.headers;
  },
  devIndicators: false,
  allowedDevOrigins: ['mac01.tail1bf17.ts.net', '127.0.0.1', 'localhost'],
  logging: { serverFunctions: false },
  serverExternalPackages: ['undici'],
  experimental: {
    extensionAlias: { '.js': ['.js', '.ts'] },
    serverActions: { bodySizeLimit: '2100kb' },
  },
};

export default config;
