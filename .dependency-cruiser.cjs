// Module boundaries: docs/adr/0011-api-modules-by-feature-with-enforced-boundaries.md
const MODULE = '^apps/api/src/modules/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'web-never-imports-api',
      comment: 'Rule 1: the web app never imports the API. Use the generated OpenAPI types.',
      severity: 'error',
      from: { path: '^apps/web/' },
      to: { path: '^apps/api/' },
    },
    {
      name: 'routes-never-import-database',
      comment: 'Rule 2: routes never import the database. Call a module interface instead.',
      severity: 'error',
      from: { path: '^apps/api/src/routes/' },
      to: { path: ['^apps/api/src/db/', '(^|/)node_modules/(kysely|pg)/'] },
    },
    {
      name: 'modules-import-only-interfaces',
      comment:
        "Rule 3: a module imports another module's interface (index.ts), never its internals.",
      severity: 'error',
      from: { path: `${MODULE}([^/]+)/` },
      to: {
        path: `${MODULE}[^/]+/`,
        pathNot: [`${MODULE}[^/]+/index\\.ts$`, `${MODULE}$1/`],
      },
    },
    {
      name: 'outside-imports-only-module-interfaces',
      comment:
        'Rule 3: code outside a module imports its interface (index.ts), never its internals.',
      severity: 'error',
      from: { pathNot: MODULE },
      to: { path: `${MODULE}[^/]+/`, pathNot: `${MODULE}[^/]+/index\\.ts$` },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.d.ts'],
    },
  },
};
