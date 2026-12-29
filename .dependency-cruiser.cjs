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
      name: 'database-only-inside-modules',
      comment: 'Rule 2: only modules touch the database. Routes call a module interface.',
      severity: 'error',
      from: {
        pathNot: [
          '^apps/api/src/modules/',
          '^apps/api/src/db/',
          '^apps/api/src/app\\.ts$',
          '^apps/api/import/',
        ],
      },
      to: { path: ['^apps/api/src/db/', '(^|/)node_modules/(kysely|pg)/'] },
    },
    {
      name: 'import-uses-only-the-postgres-driver',
      comment:
        'Rule 2, exception: the import fills its own temporary database. It never touches the app database.',
      severity: 'error',
      from: { path: '^apps/api/import/' },
      to: { path: ['^apps/api/src/db/', '(^|/)node_modules/kysely/'] },
    },
    {
      name: 'app-factory-only-creates-the-database',
      comment:
        'Rule 2: the app factory creates the database and passes it on. It imports only db/client.ts.',
      severity: 'error',
      from: { path: '^apps/api/src/app\\.ts$' },
      to: {
        path: ['^apps/api/src/db/', '(^|/)node_modules/(kysely|pg)/'],
        pathNot: '^apps/api/src/db/client\\.ts$',
      },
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
