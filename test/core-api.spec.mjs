import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import {
  COPY_FOLDER,
  SHARED_FOLDER,
  STAMP_FILE,
  check,
  copy,
  coreCheckout,
  digestOf,
  readStamp,
} from '../tools/core-api.mjs';

const made = [];

function folder() {
  const path = mkdtempSync(join(tmpdir(), 'core-api-'));
  made.push(path);
  return path;
}

function core(files = { 'index.ts': "export * from './me.js';\n", 'me.ts': 'export const me = 1;\n' }) {
  const checkout = folder();
  mkdirSync(join(checkout, SHARED_FOLDER), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(checkout, SHARED_FOLDER, name), text);
  return checkout;
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const path of made.splice(0)) rmSync(path, { recursive: true, force: true });
});

it('copies the shared folder and stamps it with where it came from', () => {
  const checkout = core();
  const product = folder();
  const stamp = copy(checkout, product);
  expect(stamp).toMatchObject({ from: SHARED_FOLDER, commit: null, files: ['index.ts', 'me.ts'] });
  expect(readdirSync(join(product, COPY_FOLDER)).sort()).toEqual([STAMP_FILE, 'index.ts', 'me.ts']);
  expect(readStamp(product)).toEqual(stamp);
  expect(stamp.digest).toBe(digestOf(join(checkout, SHARED_FOLDER)));
  expect(check(checkout, product)).toMatchObject({ ok: true, behind: false });
});

it('replaces the copy whole: a file gone from the shared folder is gone from the copy', () => {
  const checkout = core();
  const product = folder();
  copy(checkout, product);
  rmSync(join(checkout, SHARED_FOLDER, 'me.ts'));
  expect(copy(checkout, product).files).toEqual(['index.ts']);
  expect(readdirSync(join(product, COPY_FOLDER)).sort()).toEqual([STAMP_FILE, 'index.ts']);
});

it('refuses a copy that was edited, added to or cut in rogo-product', () => {
  for (const edit of [
    (copied) => writeFileSync(join(copied, 'me.ts'), 'export const me = 2;\n'),
    (copied) => writeFileSync(join(copied, 'extra.ts'), 'export {};\n'),
    (copied) => rmSync(join(copied, 'me.ts')),
  ]) {
    const checkout = core();
    const product = folder();
    copy(checkout, product);
    edit(join(product, COPY_FOLDER));
    const result = check(checkout, product);
    expect(result.ok).toBe(false);
    expect(result.lines.join('\n')).toContain('was edited here');
  }
});

it('reports a copy behind the rogo-core checkout without failing, and says nothing of it with no checkout', () => {
  const checkout = core();
  const product = folder();
  copy(checkout, product);
  writeFileSync(join(checkout, SHARED_FOLDER, 'me.ts'), 'export const me = 3;\n');
  const behind = check(checkout, product);
  expect(behind).toMatchObject({ ok: true, behind: true });
  expect(behind.lines.join('\n')).toContain('BEHIND');
  expect(check(null, product)).toMatchObject({ ok: true, behind: null });
});

it('fails with no copy, and finds a checkout only where the shared folder is', () => {
  const product = folder();
  expect(check(null, product).ok).toBe(false);
  const checkout = core();
  expect(coreCheckout(checkout, product)).toBe(checkout);
  expect(coreCheckout(folder(), product)).toBeNull();
});

it('keeps the committed copy unedited', () => {
  const stamp = readStamp();
  expect(stamp).not.toBeNull();
  expect(digestOf(COPY_FOLDER)).toBe(stamp.digest);
  expect(readFileSync(join(COPY_FOLDER, 'index.ts'), 'utf8')).toContain('./client.js');
});

it('checks only the stamp unless a checkout was named', () => {
  const root = folder();
  const product = join(root, 'rogo/_repos/rogo-product');
  const checkout = join(root, 'rogo/_repos/rogo-core');
  mkdirSync(join(checkout, SHARED_FOLDER), { recursive: true });
  writeFileSync(join(checkout, SHARED_FOLDER, 'index.ts'), 'export {};');
  copy(checkout, product);
  vi.stubEnv('ROGO_CORE_CHECKOUT', undefined);
  expect(coreCheckout(undefined, product)).toBeNull();
  vi.stubEnv('ROGO_CORE_CHECKOUT', checkout);
  expect(coreCheckout(undefined, product)).toBe(checkout);
  expect(coreCheckout('missing', product)).toBeNull();
});
