/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(?:js|cjs|mjs|ts|cts|mts)$',
          '(^|/)vitest\\.config\\.[^/]+$',
          '(^|/)next-env\\.d\\.ts$',
          '(^|/)instrumentation(?:-client)?\\.ts$',
          '(^|/)proxy\\.ts$',
          '(^|/)src/app/.*\\.(?:tsx?|mdx)$',
          '(^|/)src/components/ui/.*\\.tsx$',
          '(^|/)src/features/.*/components/.*\\.tsx$',
          '(^|/)src/features/.*/api/(?:types|queries|service)\\.ts$',
          '(^|/)src/features/.*/schemas/.*\\.ts$',
          '(^|/)src/features/.*/constants/.*\\.ts$',
          '(^|/)src/types/.*\\.ts$',
          '(^|/)src/constants/.*\\.ts$',
          '(^|/)src/config/.*\\.ts$',
          '(^|/)src/i18n/.*\\.ts$',
          '(^|/)src/lib/fonts\\.ts$',
          '(^|/)src/lib/auth/(?:index|client|db|organization)\\.ts$',
          '(^|/)src/lib/features/(?:guard|registry)\\.ts$',
          '(^|/)src/lib/(?:api-client|decorators|font|format|parsers|searchparams|utils)\\.ts$',
          '(^|/)src/hooks/.*\\.ts$',
          '\\.d\\.ts$',
          '\\.test\\.(?:ts|tsx)$',
          '\\.spec\\.(?:ts|tsx)$'
        ]
      },
      to: {}
    },
    {
      name: 'features-no-cross-feature-imports',
      severity: 'error',
      comment:
        'Features are isolated: cross-feature use must go through the target feature public index (src/features/<name>/index.ts). Tests may exercise integrations directly.',
      from: {
        path: '^src/features/([^/]+)/',
        pathNot: '\\.(test|spec)\\.(ts|tsx)$'
      },
      to: {
        path: '^src/features/([^/]+)/',
        pathNot: '^src/features/$1/|^src/features/[^/]+/index\\.ts$'
      }
    },
    {
      name: 'features-no-app-imports',
      severity: 'error',
      from: { path: '^src/features/' },
      to: { path: '^src/app/' }
    },
    {
      name: 'shared-ui-no-feature-imports',
      severity: 'error',
      comment:
        'Design-system primitives stay feature-agnostic. components/layout is the app shell (composition root) and is intentionally excluded.',
      from: { path: '^src/components/(ui|themes|kbar|modal|providers)/' },
      to: { path: '^src/features/' }
    },
    {
      name: 'shared-ui-no-app-imports',
      severity: 'error',
      from: { path: '^src/components/(ui|layout|themes|kbar|modal|providers)/' },
      to: { path: '^src/app/' }
    },
    {
      name: 'lib-no-feature-imports',
      severity: 'error',
      from: { path: '^src/lib/' },
      to: { path: '^src/features/' }
    },
    {
      name: 'lib-no-app-imports',
      severity: 'error',
      from: { path: '^src/lib/' },
      to: { path: '^src/app/' }
    },
    {
      name: 'no-client-imports-server-only',
      severity: 'error',
      from: { path: '^src/.*\\.client\\.(?:ts|tsx)$' },
      to: { path: '^src/.*server-only' }
    },
    {
      name: 'no-client-reachable-server-only',
      severity: 'error',
      comment:
        'A client module must not reach server-only code transitively (direct import, re-export chain or helper module).',
      from: { path: '^src/.*\\.client\\.(?:ts|tsx)$' },
      to: { path: '^src/.*server-only', reachable: true }
    },
    {
      name: 'no-unresolved-imports',
      severity: 'error',
      comment: 'Every import must resolve; a typo must not silently drop a module from the graph.',
      from: {},
      to: { couldNotResolve: true }
    }
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    resolve: {
      // Exports-only packages (uuid, nuqs) have no main/module field;
      // dependency-cruiser ignores "exports" by default for back-compat.
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default']
    },
    // TypeScript 7's native API cannot run under Bun (its sync transport needs
    // Node's stdout._handle.fd), so use dependency-cruiser's supported swc
    // parser. swc parses TS/TSX directly - including `import type` and inline
    // `type` specifiers - and emits type-only dependencies without needing
    // tsPreCompilationDeps (which requires the tsc API).
    parser: 'swc',
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: ['^node_modules', '^\\.next', '^dist', '^build', '^coverage', '\\.d\\.ts$']
    },
    reporterOptions: {
      dot: { collapsePattern: 'node_modules/(@[^/]+/[^/]+|[^/]+)' },
      text: { highlightFocused: true }
    }
  }
};
