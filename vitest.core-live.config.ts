import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@customer': fileURLToPath(new URL('./clients/default', import.meta.url)), '@clients': fileURLToPath(new URL('./clients', import.meta.url)), '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { reporters: ['verbose'], include: ['test/core-live.ts'], hookTimeout: 30000, testTimeout: 20000 },
});
