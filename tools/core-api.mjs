import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SHARED_FOLDER = 'packages/site-api/src';
export const COPY_FOLDER = 'src/shared/core-api';
export const STAMP_FILE = 'core-api.stamp.json';

function sourceFiles(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.ts'))
    .sort();
}

export function digestOf(folder) {
  const hash = createHash('sha256');
  for (const name of sourceFiles(folder)) {
    hash.update(name);
    hash.update('\0');
    hash.update(readFileSync(join(folder, name)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function git(checkout, args) {
  try {
    return execFileSync('git', ['-C', checkout, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export function commitOf(checkout) {
  const commit = git(checkout, ['rev-parse', 'HEAD']);
  if (commit === null) return { commit: null, clean: false };
  const dirty = git(checkout, ['status', '--porcelain', '--', SHARED_FOLDER]);
  return { commit, clean: dirty === '' };
}

export function coreCheckout(from, base = root) {
  const named = from ?? process.env.ROGO_CORE_CHECKOUT;
  if (!named) return null;
  const checkout = resolve(base, named);
  return existsSync(join(checkout, SHARED_FOLDER)) ? checkout : null;
}

export function readStamp(base = root) {
  const file = join(base, COPY_FOLDER, STAMP_FILE);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function copy(checkout, base = root) {
  const source = join(checkout, SHARED_FOLDER);
  const target = join(base, COPY_FOLDER);
  const names = sourceFiles(source);
  if (names.length === 0) throw new Error('No shared folder at ' + source);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const name of names) writeFileSync(join(target, name), readFileSync(join(source, name)));
  const stamp = { from: SHARED_FOLDER, ...commitOf(checkout), digest: digestOf(target), files: names };
  writeFileSync(join(target, STAMP_FILE), JSON.stringify(stamp, null, 2) + '\n');
  return stamp;
}

export function check(checkout, base = root) {
  const stamp = readStamp(base);
  if (stamp === null) return { ok: false, lines: ['core-api: no copy — run pnpm core-api:copy'] };
  const target = join(base, COPY_FOLDER);
  if (digestOf(target) !== stamp.digest) {
    return {
      ok: false,
      lines: [
        'core-api: ' + COPY_FOLDER + ' was edited here. It is a copy of rogo-core’s ' +
          SHARED_FOLDER + ': change it there and run pnpm core-api:copy.',
      ],
    };
  }
  const from = stamp.commit === null ? 'no commit' : stamp.commit.slice(0, 12);
  const lines = ['core-api: copy of ' + from + ', unedited (' + stamp.files.length + ' files)'];
  if (checkout === null) return { ok: true, behind: null, lines };
  const behind = digestOf(join(checkout, SHARED_FOLDER)) !== stamp.digest;
  if (behind) {
    const now = commitOf(checkout).commit;
    lines.push(
      'core-api: BEHIND rogo-core at ' + checkout + ' (' +
        (now === null ? 'no commit' : now.slice(0, 12)) + ') — run pnpm core-api:copy',
    );
  } else {
    lines.push('core-api: up to date with rogo-core at ' + checkout);
  }
  return { ok: true, behind, lines };
}

function main(argv) {
  const [command, ...rest] = argv;
  const at = rest.indexOf('--from');
  const from = at === -1 ? undefined : rest[at + 1];
  const checkout = coreCheckout(from);
  if (command === 'copy' || at !== -1 || process.env.ROGO_CORE_CHECKOUT) {
    if (checkout === null) {
      console.error('core-api: no rogo-core checkout — name one with --from or ROGO_CORE_CHECKOUT');
      return 1;
    }
  }
  if (command === 'copy') {
    const stamp = copy(checkout);
    console.log(
      'core-api: copied ' + stamp.files.length + ' files from ' + checkout + ' at ' +
        (stamp.commit ?? 'no commit') + (stamp.clean ? '' : ' (uncommitted changes)'),
    );
    return 0;
  }
  if (command === 'check') {
    const result = check(checkout);
    for (const line of result.lines) console.log(line);
    return result.ok ? 0 : 1;
  }
  console.error('usage: node tools/core-api.mjs copy|check [--from <rogo-core checkout>]');
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
