<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Repository guide

Single-package Next.js 16 App Router app. Bun 1.5.0 is the only package manager and runtime for scripts (never npm, npx, Yarn or pnpm); there is no monorepo/workspace layer.

## Agent skills

Local skills live in `.agents/skills` and load on demand. Precedence: this file and `docs/ENGINEERING.md` first, then local skills, then external/global skills. Inventory, provenance and update rules are in `docs/AGENT-SKILLS.md`. Skills never override architecture boundaries, Bun-only workflows, strict TypeScript, localization or quality gates.

## Commands

- `bun install --frozen-lockfile`. Contract artefacts (`prisma/contract.json`, `prisma/contract.d.ts`) are committed; regenerate them with `bun run contract:emit` after editing `prisma/contract.prisma`.
- `bun run check` is the full gate: format, strict lint, rule coverage, workflow/lifecycle/licence/docs/skills/design-contract checks, typecheck, architecture, dead code, Bun Test, production build. The pre-push hook runs it.
- Focused checks: `bun run lint:strict`, `bun run typecheck`, `bun run arch`, `bun run design:check`, `bun run skills:check`, `bun run test`, `bun run build`.
- One test: `bun test src/path/file.test.ts -t "test name"`. Coverage: `bun run test:coverage`.

## Toolchain facts that change how you work

- **Bun Test is the only test runner** (Vitest and jsdom were removed). Test files import from `bun:test`. `bunfig.toml` preloads `scripts/test-preload.ts`, which builds `prisma/test.db` from the emitted Prisma 8 contract and seed; never point tests at the developer database.
- **TypeScript 7 is the native compiler.** `@types/bun` is required for `bun:test` types, and `tsconfig.json` lists `"types": ["bun", "node"]`. Do not remove either.
- **dependency-cruiser uses the swc parser**, because TypeScript 7's native sync API needs Node's `stdout._handle.fd` and cannot run under Bun. `scripts/arch.mjs` must pass `validate: true` (the programmatic API defaults to false, which silently disables every rule) and runs negative fixtures from `scripts/arch-fixtures`. Add a fixture whenever you add a boundary rule; module/dependency floors guard against silent degradation.
- **Playwright defaults to port 3100** (`PLAYWRIGHT_PORT`) and never reuses an existing server. A foreign app on the port would otherwise be tested instead of this one. Browser suites run against the production build by default; `E2E_DEV=1` opts into `next dev`. `E2E_AUTH=1` enables the authenticated suite against a disposable database copy.
- **Visual tests only run with `VISUAL=1`.** `bun run visual:update` writes candidates to the ignored `visual-candidates/`; `bun run visual:package` builds the approval gallery. Never accept a baseline automatically.
- **Performance is laboratory-only:** `bun run budget`, then `PERF=1 E2E_AUTH=1 bunx playwright test e2e/performance.spec.ts`, and scheduled `bun run lighthouse`. Do not claim field Core Web Vitals; there is no RUM provider.
- **`.env` pins `NEXTAUTH_URL` to a developer port.** Server-side absolute fetches use it, so keep it aligned with the port you actually run, or you will see `ECONNREFUSED`. Playwright overrides it for its own server.
- **Next 16 uses `src/proxy.ts`** instead of `middleware.ts`. Routing is locale-prefixed via next-intl under `src/app/[locale]`.

## Structure and boundaries

- `src/app/[locale]` holds route entrypoints; `src/features/<name>` owns feature code and exposes cross-feature imports only through its `index.ts`; `src/components/ui` is vendored design-system code; `src/lib` is shared/server code; `src/i18n` holds routing and message loading.
- Boundaries are enforced by `.dependency-cruiser.cjs`: features never import each other's internals, shared UI never imports features or app code, and lib never imports features or app code.
- `prisma/dev.db` is generated (`bun run db:init`) and ignored. Generated databases (`prisma/test.db`, `prisma/e2e*.db`) are ignored too; never commit them.
- CI actions must stay pinned to full commit SHAs; `bun run workflow:check` rejects tags, missing permissions and `continue-on-error`.

# Engineering rules

- **Read `docs/ENGINEERING.md`** before changing tooling, architecture, lint policy, CI or security configuration. It is the rule-to-enforcement contract.
- **No silent exceptions.** Any lint suppression, rule override or skipped check must be recorded in the exception register in `docs/ENGINEERING.md` with a reason, owner and review date.
- **Types:** strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`. No `any`, no non-null assertions to silence errors, no unhandled promises. All `no-unsafe-*` rules are errors.
- **Rendering:** Server Components by default; `'use client'` only at interactive boundaries; preserve static-export compatibility.
- **Dead code:** `knip.json` is the source of truth for entries and intentional ignores. Do not add ignores without a recorded reason.
- **Provenance:** licence obligations and vendored-component origins are in `docs/PROVENANCE.md`.
