import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@customer': fileURLToPath(new URL('./clients/default', import.meta.url)), '@clients': fileURLToPath(new URL('./clients', import.meta.url)), '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    projects: [
      { extends: true, test: {
        name: 'node', exclude: [...configDefaults.exclude, '**/*.dom.spec.tsx'],
      } },
      { extends: true, test: {
        name: 'interaction', environment: 'jsdom', include: ['**/*.dom.spec.tsx'],
        setupFiles: ['./test/dom.ts'],
      } },
    ],
  },
});
