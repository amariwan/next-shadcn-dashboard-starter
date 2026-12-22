# Module System

The module system is an optional, build-time distribution layer on top of this Next.js foundation:

- **Versioned foundation packages** provide the stable primitives (`src/lib/modules`, `src/components/ui`).
- **Source-owned modules** are copied into the application from a shadcn-compatible registry, so applications can read and modify every line.
- **A Bun CLI** (`scripts/starter/cli.ts`) plans, installs, removes, upgrades, migrates and validates.
- **Declarative presets** select modules and app-level overrides.
- **Application-owned business logic** lives in `src/app`, `src/providers`, `src/modules/*/app` and `starter.config.json`.

There is no runtime plugin loader, custom router, dependency-injection container or module federation. Composition happens at build time: the CLI writes static imports, route files and provider wrappers.

## Module manifests

A module manifest is validated by `src/lib/modules/schema.ts` and resolved by `src/lib/modules/resolve.ts`. It declares:

| Field                                           | Purpose                                                 |
| ----------------------------------------------- | ------------------------------------------------------- |
| `id`, `version`, `kind`                         | Identity and compatibility                              |
| `foundation.name`, `foundation.compatibleRange` | Foundation compatibility window                         |
| `requires`, `optional`                          | Dependency graph                                        |
| `capabilities`, `conflicts`                     | Capability ownership and conflicts                      |
| `exports`                                       | Public entrypoints                                      |
| `routes`, `navigation`                          | Build-time contributions (API routes declare `methods`) |
| `env`, `permissions`, `providers`               | Runtime requirements                                    |
| `migrations`                                    | Declarative, versioned data/source migrations           |
| `install`, `remove`                             | File ownership expectations                             |
| `extensionPoints`, `tests`                      | Extension contracts and test requirements               |

Resolution rejects invalid manifests, missing dependencies and providers, circular dependencies, duplicate routes, capability conflicts and incompatible foundation versions before a single file is written.

API routes must declare their HTTP `methods`. The generator re-exports exactly those named handlers instead of a default export, and a route that declares none is a generation error. Routes with `requiresAuth: true` are wrapped with a server-side session check (`401` for API routes, `notFound()` for pages and layouts); resolution fails if the `auth` module is not installed, unless an app override sets `requiresAuth` to false (the minimal preset does this explicitly).

## Registry

`registry/registry.json` follows the shadcn registry shape (`items`, `files`, `registryDependencies`, `dependencies`). The registry adds `meta.starter`:

- `kind: "module" | "preset" | "theme" | "config"`
- `manifest` or `preset` points at the declarative resource.

Dependencies use namespaced, versioned references such as `@starter/workspaces@1.2.0`. The resolver follows the tree depth-first, rejects cycles and version mismatches, and pins versions for reproducibility.

The index can hold every shadcn-style resource: UI components (`registry:ui`), blocks, hooks, themes, pages, configuration files and application modules. The shadcn CLI consumes the standard items; `starter add` consumes items that carry a module manifest. Functionality that shadcn already provides is not reimplemented.

## CLI

```bash
bun run starter create my-app --preset preset-saas-multitenant
bun run starter add billing
bun run starter remove billing
bun run starter upgrade
bun run starter migrate --dry-run
bun run starter generate
bun run starter generate module inventory --title Inventory
bun run starter generate client openapi.json --out src/generated/api-client.ts
bun run starter sbom --out sbom.json
bun run starter list
bun run starter graph --format mermaid
bun run starter doctor
bun run starter registry list
bun run starter bench
```

Global flags: `--json`, `--dry-run`, `--force`, `--cwd`, `--registry`, `--preset`, `--profile`, `--module`, `--install`.

`--profile <name>` resolves the application profile to the preset that declares it (`presetForProfile`), so profiles and presets cannot drift into two separate vocabularies. `starter list` prints the profile-to-preset mapping; a profile claimed by zero or several presets is an error.

Exit codes are stable: `0` ok, `1` error, `2` usage, `3` resolution, `4` migration, `5` validation, `6` conflict.

`--json` emits one envelope:

```json
{
  "ok": true,
  "command": "add",
  "data": {},
  "errors": [],
  "warnings": [],
  "meta": { "cliVersion": "1.0.0", "at": "2026-01-01T00:00:00.000Z", "dryRun": false }
}
```

## Extension and override precedence

Extension contributions are typed by extension point (`navigation`, `dashboard.widgets`, `dashboard.routes`, `settings`, `theme`, `command`, `layout`, `provider`). Precedence is deterministic:

1. Application overrides (`starter.config.json`) win.
2. Module contributions are ordered by `order`, then module id.
3. Foundation defaults are lowest.

`resolveExtensions` reports every shadowed contribution, so an override never hides silently.

Navigation overrides merge into the winning nav item. `dashboard.routes` overrides may change `path`, `kind`, `requiresAuth` or `featureId`; the generator re-checks route uniqueness afterwards. Other points are validated against the extension points declared by installed modules and emitted as typed data in `src/generated/extensions.ts`. Invalid overrides (wrong field types, undeclared points, conflicting routes) fail generation instead of being ignored.

## Upgrade and migration safety

`.starter/state.json` records the foundation lock, installed module versions, per-file sha256 hashes, applied migrations and an append-only history.

- Every write/delete is planned against the recorded hash.
- Modified files are conflicts; `--force` overwrites or deletes them only after copying a backup.
- Migrations run one transaction at a time: a failure stops the run but keeps earlier successes.
- Applied migrations are recorded before file upgrades, so a later conflict cannot cause a migration to run twice.
- `append-line` is idempotent, `package-dependency` edits `package.json`, and `dry-run` never writes.
- Generated files are tracked in `.starter/generated.json`; stale files are removed only when they are unmodified.
- `upgrade --foundation` moves the foundation lock forward only after every installed module still resolves against the new version.

## Backend independence

Modules talk to external services through contracts (`src/modules/<id>/api`). The AI module is an example: it calls `AI_API_URL` over HTTP and runs no model locally. The starter's own backend integration is optional and never duplicated in the frontend.

`starter generate client <openapi.json>` turns an OpenAPI 3 document into a typed fetch client (`ApiConfig`, `ApiError`, component interfaces, one function per operation). It is opt-in: no client is generated until you provide a spec.

## Supply chain and release engineering

- `starter sbom --out sbom.json` emits a deterministic CycloneDX 1.5 SBOM with npm purls and SHA-256 hashes for installed modules.
- Module manifests and per-file hashes are the provenance record; `.starter/state.json` is reproducible from the registry pins.
- `bun run licenses:check`, `bun run security:check` and `bun run workflow:check` enforce license, security and CI policy.
- `bun run check` is the release gate; CI actions stay pinned to commit SHAs.
- Nothing is published or deployed by the CLI. Publishing requires explicit authorization.

## Architecture enforcement

`starter doctor` checks more than file names:

- Client components are followed transitively through local imports; reaching `@server-only` code is an error.
- Module internals are private: external importers may use `@/modules/<id>` (its index) or any entrypoint the manifest declares in `exports`. Generated App Router wrappers are the single sanctioned deep import.
- Manifests, providers, routes and generated files must stay in sync.

Negative fixtures live in `scripts/starter-fixtures/modules` and `scripts/starter/architecture.test.ts`.

## Acceptance tests

`scripts/starter/cli.test.ts` generates independent applications in temporary directories:

1. Minimal public application.
2. Multi-tenant SaaS application.
3. External-backend AI platform.
4. Business application using a newly scaffolded `inventory` module.

Each run asserts that unselected modules are absent from installed files, generated route files and generated composition, then exercises install, removal, upgrade, migration conflicts and incompatible configurations. `starter bench` records create, generate and install timings plus generated source size.

## Known limitations

- Registry items are source files, not compiled packages; there is no cryptographic signature on registry content yet.
- Bundle-size measurement in `bench` is source bytes, not a minified client bundle; a production build is still the authoritative number. Build time and runtime performance require an installed generated app and are not measured in CI.
- Migrations are declarative file/package operations. Destructive database migrations must be authored and reviewed in application-owned code.
- The OpenAPI generator covers OpenAPI 3 JSON with JSON request/response bodies; multipart, callbacks, security schemes and YAML input are out of scope.
- The generated application is intentionally lean and does not copy the entire foundation UI kit; install the components you need through the registry.
