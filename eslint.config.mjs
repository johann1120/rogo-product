import { dirname, relative, resolve, sep } from 'node:path';
import tseslint from 'typescript-eslint';
import { boundaries } from './tools/boundaries.mjs';
import tsconfig from './tsconfig.json' with { type: 'json' };

const aliases = Object.entries(tsconfig.compilerOptions.paths)
  .map(([name, [path]]) => [name.slice(0, -1), path.slice(0, -1)]);

function repoPath(root, path) {
  return relative(root, path).split(sep).join('/');
}

const boundaryRule = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const source = repoPath(context.cwd, context.filename);
    const checks = boundaries.flatMap(({ name, from, to }) => {
      const match = source.match(from.path);
      if (!match) return [];
      const pattern = (path) => new RegExp(path.replaceAll('$1', RegExp.escape(match[1] ?? '')));
      return [{ name, forbidden: pattern(to.path), allowed: to.pathNot && pattern(to.pathNot) }];
    });

    function check(node) {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') return;
      const alias = aliases.find(([prefix]) => specifier.startsWith(prefix));
      if (!alias && !specifier.startsWith('.')) return;
      const path = alias
        ? resolve(context.cwd, specifier.replace(alias[0], alias[1]))
        : resolve(dirname(context.filename), specifier);
      const target = repoPath(context.cwd, path) + '/';
      for (const { name, forbidden, allowed } of checks) {
        if (forbidden.test(target) && !allowed?.test(target)) {
          context.report({ node, message: name + ' forbids importing ' + specifier });
        }
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

export default [
  { ignores: ['**/_rogo/**', '.next/**', 'out/**', 'coverage/**', 'next-env.d.ts', 'src/shared/core-api/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx,js,jsx,mjs}', 'clients/**/*.{ts,tsx,js,jsx,mjs}'],
    plugins: { architecture: { rules: { boundary: boundaryRule } } },
    rules: { 'architecture/boundary': 'error' },
  },
  {
    files: ['src/**/*.{ts,tsx,js,jsx,mjs}', 'clients/**/*.{ts,tsx,js,jsx,mjs}'],
    ignores: ['src/domains/work-items/infrastructure/cookie-settings.ts'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: 'Identifier[name=/^(localStorage|sessionStorage|cookieStore|indexedDB|cookie)$/], Literal[value=/^(localStorage|sessionStorage|cookieStore|indexedDB|cookie)$/]',
        message: 'Access browser storage through the settings adapter.',
      }],
    },
  },
];
