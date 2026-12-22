# Engineering Governance

This document is the enforced contract for the frontend platform. `AGENTS.md` holds
agent-facing working rules; this file maps each mandatory requirement to the mechanism
that enforces it, the command that validates it, and the owner accountable for it.

Every requirement is classified as one of:

- **Automatically enforced** - a command fails when the requirement is violated.
- **Manually verified** - a human or release run checks it; the check is recorded here.
- **Not applicable** - the requirement does not apply to this repository (evidence given).
- **Awaiting approved remediation** - a documented gap with an owner, a ratchet or a
  proposed exception that still needs maintainer approval.

## Verified toolchain

| Concern                   | Tool                            | Version                  |
| ------------------------- | ------------------------------- | ------------------------ |
| Package manager / scripts | Bun                             | 1.5.0 (`packageManager`) |
| Framework                 | Next.js (App Router, Turbopack) | 16.5.3                   |
| UI runtime                | React / React DOM               | 19.3.1                   |
| Language                  | TypeScript (native compiler)    | 7.1.2                    |
| Lint / format             | Oxlint / Oxfmt                  | 1.98.0 / 0.83.0          |
| Styling                   | Tailwind CSS                    | 4.3.5                    |
| Unit / integration tests  | Bun Test                        | 1.5.0 (built in)         |
| Browser / a11y tests      | Playwright + axe-core           | 1.66.1 / 4.14.1          |
| Architecture              | dependency-cruiser + swc        | 18.9.1 / 1.16.32         |
| Dead code / dependencies  | Knip                            | 6.57.0                   |
| Performance budgets       | Lighthouse CI                   | 0.18.0                   |
| Data layer                | Prisma + libSQL adapter         | 7.10.1                   |

Bun is the only supported package manager. `npm`, `npx`, `yarn`, and `pnpm` are not used.

## Quality gates

Run the fast gate set with `bun run check`. Browser and performance suites are separate
because they need browser binaries and a production build.

| Gate                    | Command                            | Enforced by        | CI job          |
| ----------------------- | ---------------------------------- | ------------------ | --------------- |
| Formatting              | `bun run format:check`             | Oxfmt              | `quality`       |
| Linting                 | `bun run lint:strict`              | Oxlint, type-aware | `quality`       |
| Type safety             | `bun run typecheck`                | `tsc --noEmit`     | `quality`       |
| Architecture + rules    | `bun run arch`                     | dependency-cruiser | `quality`       |
| Dead code / unused deps | `bun run dead-code`                | Knip               | `quality`       |
| Documentation links     | `bun run docs:check`               | repository script  | `quality`       |
| Agent skills            | `bun run skills:check`             | repository script  | `quality`       |
| Design contracts        | `bun run design:check`             | repository script  | `quality`       |
| Lint rule coverage      | `bun run lint:coverage`            | Oxlint fixtures    | `quality`       |
| Workflow configuration  | `bun run workflow:check`           | repository script  | `quality`       |
| Lifecycle scripts       | `bun run security:check`           | Bun + allowlist    | `quality`       |
| Dependency licenses     | `bun run licenses:check`           | repository script  | `quality`       |
| Unit / integration      | `bun run test`                     | Bun Test           | `quality`       |
| Production build        | `bun run build`                    | Next.js            | `build`         |
| Browser / a11y          | `bun run test:e2e`                 | Playwright + axe   | `build` (smoke) |
| Visual candidates       | `bun run visual:update`            | Playwright         | on demand       |
| Bundle budgets          | `bun run budget`                   | repository script  | on demand       |
| Production performance  | `bun run perf`                     | Playwright         | on demand       |
| Lighthouse budgets      | `bun run lighthouse`               | Lighthouse CI      | on demand       |
| Dependency audit        | `bun audit`                        | Bun                | `security`      |
| Dependency review       | `actions/dependency-review-action` | GitHub             | `security`      |

CI installs with `bun install --frozen-lockfile` and caches only Bun's package
tarball cache (`~/.bun/install/cache`), never `node_modules` or build output, so a
stale cache cannot hide a broken install.

## Rule-to-enforcement matrix

| Rule ID   | Mandatory requirement                                                                                                                                                                     | Enforcement mechanism                                                                        | Validation command                                                     | Exception policy                                                     | Owner                | Status                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------- | ----------------------------- |
| ARCH-01   | No circular dependencies                                                                                                                                                                  | dependency-cruiser `no-circular`                                                             | `bun run arch`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| ARCH-02   | Features are isolated; cross-feature imports use the public `index.ts`                                                                                                                    | `features-no-cross-feature-imports`                                                          | `bun run arch`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| ARCH-03   | Features never import `src/app`                                                                                                                                                           | `features-no-app-imports`                                                                    | `bun run arch`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| ARCH-04   | Shared UI never imports features or app code                                                                                                                                              | `shared-ui-no-feature-imports`, `shared-ui-no-app-imports`                                   | `bun run arch`                                                         | `components/layout` is the composition root                          | Frontend platform    | Automatically enforced        |
| ARCH-05   | `src/lib` never imports features or app code                                                                                                                                              | `lib-no-feature-imports`, `lib-no-app-imports`                                               | `bun run arch`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| ARCH-06   | Client modules never import server-only modules                                                                                                                                           | `no-client-imports-server-only`                                                              | `bun run arch`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| ARCH-07   | Every boundary rule is proven to fire on a deliberate violation (static, dynamic, type-only, alias, re-export chain, circular, transitive client/server, unresolved, client/server)       | Negative fixtures in `scripts/arch-fixtures`                                                 | `bun run arch`                                                         | Adding a rule requires a fixture                                     | Frontend platform    | Automatically enforced        |
| ARCH-08   | Architecture enforcement cannot silently degrade after upgrades                                                                                                                           | Module/dependency floors plus environment-issue guard in `scripts/arch.mjs`                  | `bun run arch`                                                         | Floors may only be raised                                            | Frontend platform    | Automatically enforced        |
| ARCH-09   | TypeScript 7 / dependency-cruiser compatibility is resolved or proven                                                                                                                     | swc parser; native TS API is Node-only (`stdout._handle.fd`), so it cannot run under Bun     | `bun run arch`                                                         | Revisit when TS ships a Bun-compatible sync API                      | Frontend platform    | Automatically enforced        |
| TYPE-01   | Strict TypeScript with `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`                                                                                                           | `tsconfig.json` + `next build`                                                               | `bun run typecheck`                                                    | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-02   | No unsafe assignment, member access, argument, return or call                                                                                                                             | Oxlint type-aware rules at error severity                                                    | `bun run lint:strict`                                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-03   | No floating promises                                                                                                                                                                      | `typescript/no-floating-promises`                                                            | `bun run lint:strict`                                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-04   | No misused promises in void contexts                                                                                                                                                      | `typescript/no-misused-promises`                                                             | `bun run lint:strict`                                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-05   | No unsafe type assertions                                                                                                                                                                 | `typescript/no-unsafe-type-assertion`                                                        | `bun run lint:strict`                                                  | Documented overrides for vendored UI and tests                       | Frontend platform    | Automatically enforced        |
| TYPE-06   | Exhaustive state handling                                                                                                                                                                 | `typescript/switch-exhaustiveness-check`                                                     | `bun run lint:strict`                                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-07   | React Hooks correctness                                                                                                                                                                   | `react/rules-of-hooks`, `react/exhaustive-deps`                                              | `bun run lint:strict`                                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| TYPE-08   | Server/client boundary correctness                                                                                                                                                        | `no-client-imports-server-only` + Next.js rules                                              | `bun run arch && bun run lint:strict`                                  | None                                                                 | Frontend platform    | Automatically enforced        |
| SEC-01    | Known dependency advisories block the pipeline                                                                                                                                            | `bun audit`                                                                                  | `bun audit`                                                            | None                                                                 | Security maintainers | Automatically enforced        |
| SEC-02    | `postcss-selector-parser` advisory investigated                                                                                                                                           | Package is absent from the dependency tree                                                   | `bun audit`; `find node_modules -type d -name postcss-selector-parser` | Reopen if it returns                                                 | Security maintainers | Not applicable                |
| SEC-03    | GitHub Actions are pinned to immutable commits                                                                                                                                            | `workflow:check` verifies 40-hex SHAs                                                        | `bun run workflow:check`                                               | Renovate updates with review                                         | Security maintainers | Automatically enforced        |
| SEC-04    | CI uses least-privilege permissions                                                                                                                                                       | Explicit top-level `permissions`; `workflow:check`                                           | `bun run workflow:check`                                               | Job-level elevation with justification                               | Security maintainers | Automatically enforced        |
| SEC-05    | Unauthorized dependency lifecycle scripts stay blocked                                                                                                                                    | Bun default blocking + reviewed allowlist                                                    | `bun run security:check`                                               | See EX-05                                                            | Security maintainers | Automatically enforced        |
| SEC-06    | Dependency licenses are permissive                                                                                                                                                        | `licenses:check` against an allowlist                                                        | `bun run licenses:check`                                               | New license requires legal review                                    | Frontend platform    | Automatically enforced        |
| SEC-07    | Vendored component provenance is recorded                                                                                                                                                 | `docs/PROVENANCE.md`; `src/components/ui` generated from shadcn/ui (MIT)                     | Manual review against `components.json`                                | None                                                                 | Frontend platform    | Manually verified             |
| SEC-08    | Lockfile integrity                                                                                                                                                                        | `bun install --frozen-lockfile` in CI                                                        | CI `quality`/`build`/`security`                                        | None                                                                 | Frontend platform    | Automatically enforced        |
| PERF-01   | Route-specific JavaScript budgets                                                                                                                                                         | `bundle-budget` (manifest floor) plus Playwright capture (authoritative)                     | `bun run budget && bun run perf`                                       | Raise only with approval                                             | Frontend platform    | Automatically enforced        |
| PERF-02   | Route-specific CSS budgets                                                                                                                                                                | Browser capture compared with `perf-budgets.json`                                            | `bun run perf`                                                         | Raise only with approval                                             | Frontend platform    | Automatically enforced        |
| PERF-03   | Static bundle estimate is validated against real browser requests                                                                                                                         | Playwright proves every manifest chunk is requested; budgets are calibrated from the capture | `bun run perf`                                                         | None                                                                 | Frontend platform    | Automatically enforced        |
| PERF-04   | Lighthouse runs against the production artifact                                                                                                                                           | `next start` of the built output in `lighthouserc.json`; scheduled `lighthouse.yml`          | `bun run lighthouse`                                                   | Requires a Chrome binary                                             | Frontend platform    | Automatically enforced        |
| PERF-05   | LCP, CLS, TBT, transferred bytes and long tasks are recorded                                                                                                                              | Lighthouse assertions + `test-results/performance-results.json`                              | `bun run perf && bun run lighthouse`                                   | None                                                                 | Frontend platform    | Automatically enforced        |
| PERF-06   | Laboratory metrics are not presented as field metrics                                                                                                                                     | This document and `perf-budgets.json` note; no RUM integration exists                        | Manual review                                                          | Add a RUM provider before claiming field CWV                         | Frontend platform    | Manually verified             |
| VIS-01    | Deterministic visual candidates are generated                                                                                                                                             | `visual:update` writes to `visual-candidates/`                                               | `bun run visual:update`                                                | None                                                                 | Frontend platform    | Automatically enforced        |
| VIS-02    | Landing, docs, navigation, command palette, light/dark and responsive layouts are covered                                                                                                 | `e2e/visual.spec.ts` (13 candidates generated and inspected against the production build)    | `bun run visual:update`                                                | Authenticated states need the seeded admin                           | Frontend platform    | Manually verified             |
| VIS-03    | Baselines require maintainer approval and are never auto-approved                                                                                                                         | Approved baselines live in `e2e/__screenshots__`; candidates in a separate ignored directory | `bun run visual`                                                       | See EX-02                                                            | Frontend platform    | Awaiting approved remediation |
| TEST-01   | Critical interactive behavior has behavioral coverage                                                                                                                                     | Bun Test suites plus Playwright smoke and authenticated suites                               | `bun run test && bun run test:e2e`                                     | New feature without a test is rejected                               | Frontend platform    | Automatically enforced        |
| TEST-02   | Chromium, Firefox and WebKit compatibility                                                                                                                                                | Three Playwright projects; smoke and authenticated suites run in the CI `build` job          | `bun run test:e2e`                                                     | Browser-specific skip needs a reason                                 | Frontend platform    | Automatically enforced        |
| TEST-03   | Documentation has no broken links                                                                                                                                                         | `docs:check` checks relative paths and anchors                                               | `bun run docs:check`                                                   | External links are network-dependent (EX-04)                         | Frontend platform    | Automatically enforced        |
| TEST-04   | No coverage-only tests                                                                                                                                                                    | Code review                                                                                  | Review checklist                                                       | None                                                                 | Frontend platform    | Manually verified             |
| TEST-05   | Every type-aware rule is proven to fire on a fixture                                                                                                                                      | `scripts/lint-fixtures` + `lint:coverage`                                                    | `bun run lint:coverage`                                                | A rule without a fixture is rejected                                 | Frontend platform    | Automatically enforced        |
| AGENT-01  | Local agent skills stay loadable and traceable: valid frontmatter, unique names, resolvable links, pinned upstream revisions                                                              | `scripts/check-skills.mjs`                                                                   | `bun run skills:check`                                                 | Adapted upstream skills must pin a commit (see docs/AGENT-SKILLS.md) | Frontend platform    | Automatically enforced        |
| DESIGN-01 | Design contracts hold: theme tokens are complete and mapped, motion durations are tokenized, reduced motion exists, and arbitrary spacing/color/typography/elevation stay out of app code | `scripts/check-design-contracts.mjs` + `design-contracts.json`                               | `bun run design:check`                                                 | Vendored `src/components/ui` is allowlisted by path                  | Frontend platform    | Automatically enforced        |
| CI-01     | Workflow syntax and configuration are valid                                                                                                                                               | `Bun.YAML` parse plus structural checks in `workflow:check`                                  | `bun run workflow:check`                                               | GitHub schema validation on first push                               | Frontend platform    | Automatically enforced        |
| CI-02     | Clean-environment frozen install works                                                                                                                                                    | `bun install --frozen-lockfile`                                                              | CI `quality`/`build`/`security`                                        | None                                                                 | Frontend platform    | Automatically enforced        |
| CI-03     | Mandatory jobs fail closed                                                                                                                                                                | No `continue-on-error`; `lint:strict`, `--frozen-lockfile`, audit                            | CI logs                                                                | None                                                                 | Frontend platform    | Automatically enforced        |
| CI-04     | Caching cannot conceal failures                                                                                                                                                           | Only the Bun tarball cache is restored                                                       | CI logs                                                                | None                                                                 | Frontend platform    | Automatically enforced        |
| CI-05     | An actual CI execution has been observed                                                                                                                                                  | GitHub Actions                                                                               | CI run URL                                                             | See EX-06                                                            | Frontend platform    | Awaiting approved remediation |
| GOV-01    | Every exception has scope, owner and review date                                                                                                                                          | Exception register below                                                                     | Manual review                                                          | None                                                                 | Frontend platform    | Manually verified             |
| GOV-02    | Every mandatory requirement has an enforcement classification                                                                                                                             | This matrix                                                                                  | Manual review                                                          | None                                                                 | Frontend platform    | Manually verified             |

## TypeScript policy

`tsconfig.json` enables `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, and
`verbatimModuleSyntax`. Optional properties that may receive an explicit `undefined` must be
declared `prop?: T | undefined`; types are imported with `import type`.

The native TypeScript 7 compiler is authoritative for type checking. The `next build` type
check and `tsc` must both pass.

## Architecture

Rules live in `.dependency-cruiser.cjs` and are executed by `scripts/arch.mjs`. The script
also runs the negative fixtures in `scripts/arch-fixtures` and asserts that each boundary
fires from the exact fixture that violates it, including type-only, dynamic and path-alias
imports. It fails if the cruised module or dependency count drops below the recorded floors,
or if dependency-cruiser reports a missing transpiler.

dependency-cruiser uses swc rather than the TypeScript API. TypeScript 7's native sync API
needs Node's `stdout._handle.fd`, which Bun does not provide, so the tsc-backed parser is
unavailable in this Bun-only repository. swc parses TS/TSX directly and reports type-only
dependencies; the negative type-only fixture proves it.

## Testing layers

- **Unit / integration** (`src/**/*.test.ts`, `scripts/**/*.test.mjs`): domain logic, services,
  route handlers, RBAC and tenant isolation, i18n integrity, and bundle-budget failure paths.
  `scripts/test-preload.ts` builds `prisma/test.db` from the emitted contract + seed, so tests can never
  mutate the developer database.
- **Browser end-to-end and accessibility** (`e2e/`): Playwright on Chromium, Firefox and
  WebKit, with axe-core WCAG 2.1 A/AA scans and keyboard-focus checks. Authenticated runs use
  a disposable copy of the database (`prisma/e2e.db`) and cover sign-in success/failure,
  protected routes, sign-out, protected APIs, cross-tenant denial, tampered sessions,
  information exposure, data-table rendering and the command palette.
- **Visual regression** (`e2e/visual.spec.ts`): deterministic screenshots of the sign-in
  landing page (light/dark/desktop/mobile), about page (light/dark), dashboard navigation
  (light/dark/desktop/mobile), users table and the command palette.
  `visual:update` writes candidates to the ignored `visual-candidates/` directory, and
  `visual:package` produces an HTML/JSON approval package; accepting a baseline is a human
  decision.
- **Performance** (`e2e/performance.spec.ts`): production-build lab capture of JS/CSS body
  bytes, transferred bytes, LCP, CLS, TBT, long tasks, runtime errors and command-palette
  latency for public and authenticated routes, cross-checked against the static
  bundle-budget calculation.
- **Lighthouse** (`lighthouserc.json`): runs against the built production server and
  asserts accessibility, best practices, performance, LCP, CLS, TBT, byte weight and main
  thread work.

Lighthouse and Playwright numbers are **laboratory** measurements, not field Core Web
Vitals. INP is not claimed from either. Real-user metrics require a RUM provider that this
repository does not yet integrate.

## Test framework decision

Bun Test is retained. The suite only used `describe`, `expect`, `it` and `beforeEach`; there
were no Vitest-specific mocks, snapshots, jsdom environment or fake timers. The suite was
migrated to `bun:test` and all 115 tests pass, including the SQLite integration tests, which
Bun runs sequentially by default. Coverage is produced by `bun test --coverage`. Vitest,
`@vitest/coverage-v8` and `jsdom` were removed, so the repository has one test framework.

Mutation testing was evaluated rather than added: StrykerJS has no first-class Bun Test
runner, so adopting it would reintroduce a second test framework. A manual mutation of
`hasOrgPermission` (forcing `return true`) was caught by 2 failing RBAC tests, which is the
targeted evidence we need without new tooling. Revisit if Stryker adds a Bun runner.

## Security

- `bun audit` is the dependency advisory source; `actions/dependency-review-action` blocks
  newly vulnerable dependencies on pull requests.
- `mysql2` (a Prisma CLI dependency used for MySQL tooling; this app uses SQLite) is pinned
  through a `package.json` override to a patched release. The original 3.24.4 resolution was
  affected by GHSA-f763-mv98-7rv9 (SQL injection under `NO_BACKSLASH_ESCAPES`, affected
  `<=3.24.6`). The override is the smallest remediation that keeps Prisma at its reviewed
  version; `bun audit` now reports no advisories and `bunx prisma validate` still passes.
- `licenses:check` walks every package root, including nested `node_modules`, and reviews
  `@img/sharp-libvips-*` by scope prefix so the LGPL decision is identical on macOS, Linux
  and every architecture instead of depending on which optional binary happens to be
  installed. `scripts/check-licenses.test.mjs` covers the prefix review, a denied GPL
  package, an unreviewed license and nested package discovery.
- `postcss-selector-parser` is not present anywhere in the dependency tree or lockfile. The
  previously reported advisory therefore does not apply; the check is rerun by `bun audit`
  on every CI run so it cannot silently return.
- GitHub Actions are pinned to commit SHAs, and every workflow declares explicit
  least-privilege permissions. `workflow:check` fails on mutable tags, missing permissions,
  `pull_request_target`, `continue-on-error` or an unfrozen `bun install`.
- Bun blocks dependency lifecycle scripts by default. `@swc/core`'s postinstall only verifies
  its native binding (with a wasm fallback), and `@parcel/watcher`'s install only builds from
  source when `npm_config_build_from_source=true`. Both packages load and work with their
  scripts blocked, so neither is trusted. A clean isolated-cache
  `bun install --frozen-lockfile` succeeded with scripts blocked.
- Direct dependency licenses are checked against a permissive allowlist; obligations for the
  reviewed LGPL, FSL, MPL and CC-BY packages are recorded in `docs/PROVENANCE.md`.
- Vendored UI primitives in `src/components/ui` are generated from the shadcn/ui registry
  (MIT) and are covered by this repository's MIT `LICENSE`.
- Responses set `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and
  `Permissions-Policy`; a production-build Playwright test verifies them.

## Exception register

Each entry records justification, scope, owner and review date. No entry is self-approved.

| ID    | Scope                        | Justification                                                                                      | Owner                | Review date           | Approval                    |
| ----- | ---------------------------- | -------------------------------------------------------------------------------------------------- | -------------------- | --------------------- | --------------------------- |
| EX-02 | Visual baselines             | Candidates exist but no baseline has been reviewed; approving them is a design decision            | Frontend platform    | Next design review    | Pending maintainer approval |
| EX-04 | External documentation links | Network availability makes them non-deterministic; run `bun run docs:check -- --external` manually | Frontend platform    | Ongoing               | Accepted limitation         |
| EX-05 | Blocked lifecycle scripts    | Bun blocks `@swc/core` and `@parcel/watcher` install scripts; the application works without them   | Security maintainers | 2027-03-31            | Pending security review     |
| EX-06 | CI execution evidence        | This session cannot commit or push, so no GitHub Actions run URL exists yet                        | Frontend platform    | First authorized push | Pending authorization       |

## Recorded evidence (2026-12-21)

All numbers below are laboratory measurements from this machine, not field data.

- `bun run arch`: 361 modules, 989 dependencies, zero violations. The fixture cruise
  is deterministic across two runs, covers all 27 fixture modules, and fires circular,
  re-export-chain, transitive client→server, unresolved-import, static, type-only, dynamic,
  alias, feature→app, shared UI→feature, lib→feature and direct client→server rules. The
  allowed public-index and type-only cases stay clean, and the type-only edge is present in
  the graph.
- `bun run lint:strict`: zero diagnostics. The five `no-unsafe-*` rules are enforced at
  error severity with no ratchet, suppression or exclusion.
- `bun run lint:coverage`: all eight fixtures fire (floating/misused promises, unsafe
  assignment/member access/assertion, non-exhaustive switch, rules-of-hooks,
  exhaustive-deps).
- `bun run test` (Bun Test): 115 tests in 14 files pass, including SQLite integration tests
  against the disposable `prisma/test.db`.
- `bun run budget`: JS 78,929 B (`/`), 75,042 B (`/about`), 116,556 B (`/auth/sign-in`),
  223,400 B (`/dashboard`, forms), 475,748 B (`/dashboard/users`); CSS 36,422 B per route
  (all gzip). The budget failure path is unit-tested for JS, CSS and missing budgets.
- `bun run perf` (Chromium, production build, authenticated routes included): actual
  encoded JS `/` 454,737 B, `/about` 413,223 B, `/auth/sign-in` 454,737 B, `/dashboard`
  756,731 B, `/dashboard/forms` 836,865 B, `/dashboard/users` 1,006,209 B; CSS 36,422 B;
  LCP 32-840 ms, CLS ≤ 0.001, TBT 0 ms, zero long tasks, zero runtime/hydration errors;
  command palette opened in 17-25 ms across runs.
- `bun run lighthouse` (median of 3, production build): `/auth/sign-in` LCP 365 ms, CLS
  0.0001, TBT 0 ms, 1,053,903 B transferred, performance 1.0; `/about` LCP 283 ms, CLS 0,
  TBT 0 ms, 991,600 B transferred, performance 1.0.
- `bun run test:e2e` smoke: 9/9 passed across Chromium, Firefox and WebKit.
- `bun run test:e2e:auth` (isolated DB copy): 54/54 passed across Chromium,
  Firefox and WebKit (18 per browser), covering sign-in success/failure,
  sign-out, protected routes, protected APIs, cross-tenant denial, tampered
  session cookies, information exposure, callback-URL safety, cookie
  attributes, the command palette, organization CRUD and data-table empty
  states.
- `bun run visual:update`: 13 candidates generated and inspected; none accepted
  (approval pending, EX-02). `bun run visual:package` produced `manifest.json` and
  `index.html` with SHA-256 hashes.
- Mutation check: forcing `hasOrgPermission` to return `true` failed 2 RBAC tests; the
  mutation was reverted.
- Clean install: an isolated-cache `bun install --frozen-lockfile` in an empty directory
  exited 0; `@swc/core` parsed TypeScript and `@parcel/watcher` loaded with their lifecycle
  scripts blocked.
- Workflow negative test: a temporary workflow using `actions/checkout@v4` made
  `workflow:check` exit 1; removing it restored exit 0.
- `bun audit` after the `mysql2` override: no advisories across 905 packages;
  `bunx prisma validate` still passes.
- `bun run licenses:check`: OK across 732 packages after nested-module scanning
  (687 when only the hoisted tree was scanned).

## Recorded evidence (2026-12-22)

- `bun run check`: passed (format, strict lint, rule coverage, workflow,
  security, licenses, docs, skills, design contracts, typecheck, architecture,
  dead code, Bun tests and the production build with 132 generated pages).
- `bun run test:e2e`: 67 passed, 5 skipped (performance gated by `PERF`, security
  headers skipped on Firefox/WebKit by design) across Chromium, Firefox and
  WebKit.
- `bun run perf`: bundle budgets within limits and the production performance
  test passed.
- `bun run visual:update`: 13 candidates regenerated and inspected; no baseline
  approved (EX-02).
- `E2E_AUTH=1 bunx playwright test e2e/authenticated.spec.ts --project=chromium`:
  19 passed after verifying the session in the dashboard layout.
- Not run: `bun run lighthouse` (needs a separate Chrome binary).
- Module system: 87 generation/resolution tests pass; generated SaaS and
  minimal applications build; `starter doctor` passes on the foundation.
  Profiles resolve to registry presets through `--profile`, and API route
  wrappers re-export declared HTTP methods with a `requiresAuth` guard.

## Change control

Changing a rule, budget, baseline or allowlist requires review against this document.
Suppressions must reference a rule ID and an exception entry. Adding an exception without an
owner and review date is a review failure.

Budget ratchets may only move downward without approval. Visual baselines, performance
budgets, security exceptions and architecture exceptions require maintainer approval and can
never be approved autonomously.
