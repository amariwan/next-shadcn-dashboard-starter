# Validation Record

Evidence gathered for the modularity and skills work. Commands are Bun-only.

## Skipped browser tests

`bun run test:e2e` reports 5 skipped tests. All are deliberate:

| Skipped test             | Browsers            | Reason                                                               | Classification                                                                                                                    |
| ------------------------ | ------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `production performance` | 3                   | `test.skip(!process.env.PERF)`                                       | Environment-gated. Proven separately: `PERF=1 E2E_AUTH=1 bunx playwright test e2e/performance.spec.ts --project=chromium` passed. |
| `security headers`       | 2 (Firefox, WebKit) | `browserName !== 'chromium'` because headers are browser-independent | Intentional. The test runs and passes on Chromium.                                                                                |

The 13 visual tests are ignored unless `VISUAL=1`; that is a separate on-demand
suite, not missing coverage. No skipped test hides untested behavior.

## Visual candidate review

All 13 candidates in `visual-candidates/chromium` were reviewed. No baseline was
approved.

| Candidate                               | Verdict                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| landing light/dark desktop              | Intentional split auth layout; brand/quote panel is desktop-only (`hidden lg:flex`). |
| landing light mobile                    | Form-only by design below `lg`; no clipping or overlap.                              |
| sign-in light/dark desktop              | Consistent with the landing layout; no defects.                                      |
| sign-in light mobile                    | Form fits the viewport; brand panel intentionally hidden.                            |
| about light/dark desktop                | Card stack is readable in both themes.                                               |
| dashboard navigation light/dark desktop | Token and chart contrast hold in both themes.                                        |
| dashboard navigation light mobile       | Sidebar collapses, cards stack, no horizontal overflow.                              |
| users table light desktop               | Column header casing was inconsistent; fixed and the candidate regenerated.          |
| command palette light desktop           | Dialog centered, focus ring visible, list scrolls.                                   |

## Clean checkout reproducibility

- A detached worktree of `HEAD` with `bun install --frozen-lockfile` and
  `bun run check` passed.
- A fresh copy of the working tree with a frozen install and no build caches was
  also validated after reinstalling the locked dependency set.
- During the investigation, one clean copy failed `lint:strict` with 382
  tsgolint `error`-typed findings while the developer tree passed. A stale
  `tsconfig.tsbuildinfo` was masking the difference, and the installed TanStack
  Table packages were temporarily inconsistent after a version probe. With a
  consistent frozen install the failure no longer reproduced. The lesson is
  recorded because incremental caches must never be trusted as CI evidence.

## Automated checks added

- `bun run design:check` enforces the design contracts in `design-contracts.json`.
  Negative fixtures live in `scripts/design-contracts.test.ts`.
- `bun run skills:route` and `bun run skills:eval` implement the measured routing
  and evaluation harness described in `docs/SKILL-EVALUATION.md`.

## Manual checks

- Design hierarchy, density, copy quality and product truth remain human
  reviews; see `docs/DESIGN-CONTRACTS.md`.
- Visual baselines still need maintainer approval (`EX-02` in
  `docs/ENGINEERING.md`).
