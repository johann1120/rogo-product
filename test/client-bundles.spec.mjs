import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { scanClient } from '../tools/check-client.mjs';

let root;
let chunks;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'client-build-'));
  chunks = join(root, 'static/chunks');
});
afterEach(() => rmSync(root, { recursive: true }));

it('requires a build with actual client JavaScript', () => {
  expect(() => scanClient(root, 'canary')).toThrow();
  mkdirSync(chunks, { recursive: true });
  writeFileSync(join(root, 'BUILD_ID'), 'example');
  expect(() => scanClient(root, 'canary')).toThrow(/JavaScript/);
  writeFileSync(join(chunks, 'entry.js'), 'export {}');
  expect(scanClient(root, 'canary')).toBe(1);
});

it.each(['CORE_LOCAL_TOKEN_FILE', 'CORE_API_URL', 'CORE_CA_FILE', 'CORE_CLIENT_CERT_FILE',
  'CORE_CLIENT_KEY_FILE', 'PRODUCT_DATA', 'canary'])('refuses client exposure of %s', value => {
  mkdirSync(chunks, { recursive: true });
  writeFileSync(join(root, 'BUILD_ID'), 'example');
  writeFileSync(join(chunks, 'entry.js'), 'export {}');
  writeFileSync(join(chunks, 'entry.js.map'), value);
  expect(() => scanClient(root, 'canary')).toThrow(/entry.js.map/);
});
