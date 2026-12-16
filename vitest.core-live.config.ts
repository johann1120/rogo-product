import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { reporters: ['verbose'], include: ['test/core-live.ts'], hookTimeout: 30000, testTimeout: 20000 },
});
