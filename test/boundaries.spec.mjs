import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, expect, it } from 'vitest';
import { boundaries } from '../tools/boundaries.mjs';

const imports = [
  ['adapters-by-composition', 'src/app/routes', '@/domains/areas/core/ports/areas', '@/domains/areas/infrastructure/sample'],
  ['connection-by-app', 'src/platform/authentication', './current-person', '@/platform/connection/connection'],
  ['places-by-resolver', 'src/app/routes', '@/app/resolve', '@/app/core-place'],
  ['assistant-by-composition', 'src/domains/work-items/features', '../core/ports/work', '@/domains/assistant/core/ports/assistant'],
  ['intake-by-composition', 'src/domains/progress/core', './ports/progress', '@/domains/intake/core/ports/intake'],
  ['work-writes-by-composition', 'src/domains/assistant/core', './ports/assistant', '@/domains/work-items/core/ports/writes'],
  ['area-writes-by-composition', 'src/domains/work-items/core', '@/domains/areas/core/ports/areas', '@/domains/areas/core/ports/area-writes'],
  ['server-sample-state', 'src/app/routes', '@/app/resolve', '@/app/sample-state'],
  ['events-use-port', 'src/platform/shell', '@/platform/events/port', '@/platform/events/sample'],
  ['app-is-entry', 'src/platform/shell', '@/shared/ui/brand', '@/app/page'],
  ['only-app-selects-clients', 'src/domains/work-items/features', '@/shared/ui/brand', '@clients/default/config'],
  ['independent-customers', 'clients/example/customers/a', './theme', '../b/theme'],
  ['independent-clients', 'clients/example', './theme', '../other/theme'],
  ['core-api-by-adapters', 'src/domains/work-items/features', '../core/ports/work', '@/shared/core-api/index'],
  ['shared-is-independent', 'src/shared/ui', '../primitives/text', '../../platform/shell/menu'],
  ['primitives-have-no-ui', 'src/shared/primitives', './text', '../ui/brand'],
  ['domain-internals', 'src/domains/work-items/features', '@/domains/areas/core/ports/read', '@/domains/areas/core/services/read'],
  ['public-domain-ports', 'clients/example', '@/domains/work-items/core/ports/read', '@/domains/work-items/features/list'],
  ['platform-contracts', 'clients/example', '@/platform/customization/contracts/theme', '@/platform/customization/resolver/theme'],
  ['inward-core', 'src/domains/intake/core/services', '../ports/read', '../../infrastructure/api/read'],
  ['features-use-ports', 'src/domains/intake/features', '../core/ports/read', '../infrastructure/api/read'],
  ['adapters-have-no-ui', 'src/domains/intake/infrastructure/api', '../../core/ports/read', '../../features/read'],
];

it('exercises every boundary with both checkers', () => {
  expect(imports.map(([name]) => name).sort()).toEqual(boundaries.map(({ name }) => name).sort());
});

const fixtures = imports.flatMap(([rule, folder, allowed, denied]) =>
  [allowed, denied].map((specifier, index) => ({
    rule,
    source: folder + '/' + rule + '-' + index + '.ts',
    specifier,
    expected: index === 0 ? [] : [rule],
  })),
);

fixtures.push({
  source: 'src/proxy.ts', specifier: '@/platform/connection/host', expected: [],
}, {
  source: 'src/app/sample-place.ts', specifier: '@/app/sample-state', expected: [],
}, {
  source: 'src/app/resolve.ts', specifier: '@/app/sample-place', expected: [],
}, {
  source: 'src/app/routes/another.ts', specifier: '@/app/sample-place', expected: ['places-by-resolver'],
}, {
  source: 'src/app/core-place.ts', specifier: '@/platform/connection/config', expected: [],
}, {
  source: 'src/domains/assistant/features/no-adapter.ts',
  specifier: '../infrastructure/sample',
  expected: ['features-use-ports'],
}, {
  source: 'src/domains/areas/infrastructure/api/areas.ts',
  specifier: '@/shared/core-api/index',
  expected: [],
}, {
  source: 'src/platform/authentication/api.ts',
  specifier: '@/shared/core-api/index',
  expected: [],
}, {
  source: 'src/app/resolve-api.ts',
  specifier: '@/shared/core-api/index',
  expected: ['core-api-by-adapters'],
}, {
  source: 'src/app/assemble.ts', specifier: '@clients/default/config', expected: ['only-app-selects-clients'],
}, {
  source: 'src/domains/work-items/core/ports/extensions.ts', specifier: '@/platform/customization/contracts/types', expected: [],
}, {
  source: 'src/app/extensions.ts',
  specifier: '@clients/default/config',
  expected: [],
});

const eslint = new ESLint();
let graph;

beforeAll(() => {
  const root = mkdtempSync(join(tmpdir(), 'product-imports-'));
  function write(path, code) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, code);
  }
  try {
    copyFileSync('tsconfig.json', join(root, 'tsconfig.json'));
    for (const { source, specifier } of fixtures) {
      const file = join(root, source);
      const target = specifier.startsWith('.')
        ? resolve(dirname(file), specifier)
        : join(root, specifier.replace('@/', 'src/').replace('@clients/', 'clients/'));
      if (!existsSync(target + '.ts')) write(target + '.ts', 'export {};');
      write(file, "import '" + specifier + "';");
    }
    const report = execFileSync(resolve('node_modules/.bin/depcruise'), [
      '--config', resolve('.dependency-cruiser.mjs'), '--output-type', 'json', 'src', 'clients',
    ], { cwd: root, encoding: 'utf8' });
    graph = JSON.parse(report);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it.each(fixtures)('$source imports $specifier', async ({ source, specifier, expected }) => {
  const [report] = await eslint.lintText("import '" + specifier + "';", { filePath: source });
  expect(report.messages.map(({ message }) => message)).toEqual(
    expected.map((name) => name + ' forbids importing ' + specifier),
  );
  const module = graph.modules.find((item) => item.source === source);
  expect(module?.dependencies).toMatchObject([{ module: specifier, couldNotResolve: false }]);
  const issues = graph.summary.violations.filter(({ from }) => from === source);
  expect(issues.map(({ rule }) => rule.name)).toEqual(expected);
});

it.each(['document.cookie', 'window.localStorage', 'sessionStorage', "window['indexedDB']", 'cookieStore'])(
  'limits %s to the settings adapter', async expression => {
    const check = async filePath => (await eslint.lintText('void ' + expression, { filePath }))[0].messages;
    expect(await check('src/domains/work-items/infrastructure/cookie-settings.ts')).toEqual([]);
    expect(await check('src/domains/work-items/features/list.tsx')).toMatchObject([{ ruleId: 'no-restricted-syntax' }]);
  },
);
