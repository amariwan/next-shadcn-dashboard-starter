# Third-Party Provenance

This repository vendors UI primitives and uses third-party packages. This file
records where first-party-ish code came from and which licenses apply.

## Vendored UI primitives (`src/components/ui`)

- **Origin:** shadcn/ui component patterns built on Radix UI primitives
  (`radix-ui` umbrella package), TanStack Form/Table, and dnd-kit for the Kanban.
- **Status:** copied into the repository and locally modified (formatting,
  accessibility attributes, generics, app-specific composition). They are not
  fetched from a registry at runtime.
- **License:** MIT for shadcn/ui and Radix UI. Keep upstream license headers
  where present.
- **Rules:** design-system primitives must stay feature-agnostic. This is
  enforced by dependency-cruiser (`shared-ui-no-feature-imports`,
  `shared-ui-no-app-imports`).
- **Registry trust:** every primitive is reviewed in-tree before use. Do not add
  a component by pasting registry output without reading it.

## Data table upstream adaptations

The DataTable surface was audited against the upstream projects below. The
full feature matrix and decisions are in `docs/DATA-TABLE-UPSTREAM-AUDIT.md`.
Only logic was adapted into this repository's own components; no upstream
application or complete registry was copied.

- **tablecn** (`sadmann7/tablecn`, revision
  `602dbfaa1cb9b3d70781183b72e522f3e513781d`, MIT, Copyright (c) 2024 Sadman
  Sakib): multi-sort behavior in the column header, row-header semantics,
  Escape selection clearing, visible-selection action-bar gating, pinned-cell
  state backgrounds, page clamping and page resets in the data-table hook.
- **DiceUI** (`sadmann7/diceui`, revision
  `2964ab06a73a244787e94a4d96f1d69ef7259a83`, MIT, Copyright (c) 2024 Sadman
  Sakib): documentation and the Radix-variant reference for the same
  components. No file was copied wholesale.
- **TanStack Table** (`@tanstack/react-table` / `@tanstack/table-core` 9.3.4,
  MIT): the installed table engine. Native APIs such as `functionalUpdate`,
  `getCanMultiSort`, `getSortIndex`, `setSorting` and the feature-slot row
  models are used directly rather than reimplemented.
- **nuqs** (`47ng/nuqs` 2.10.3, MIT): URL state. Retained; no new adapter.

Local modifications: components were rewritten to the repository's
`AppTableFeatures` feature set, `AppTable`/`AppColumn` aliases, shadcn/Radix
primitives, Tabler icons, next-intl messages, and strict TypeScript. Upstream
English defaults and Base UI dependencies were not imported.

## Runtime and build dependencies

Licenses are checked automatically by `bun run licenses:check`
(`scripts/check-licenses.mjs`). Permissive and weak-copyleft licenses
(MPL/EPL/LGPL) are accepted for unmodified dependencies; strong copyleft,
source-available and unknown licenses require an explicit reviewed entry in the
script and in the exception register in `docs/ENGINEERING.md`.

Current reviewed entries:

- `@img/sharp-libvips-*`: LGPL-3.0-or-later, unmodified prebuilt native binary,
  dynamically linked. The review covers the whole scope (every platform and
  architecture binary), not just the one installed on the checking machine.
- `sentry` (CLI): FSL-1.1-Apache-2.0, build-time tool only, not distributed.

The license check scans nested `node_modules` as well as hoisted packages, so a
transitive duplicate cannot bypass the allowlist.

### License obligations, not just identifiers

- **LGPL-3.0-or-later (`@img/sharp-libvips-*`)**: keep the license notice, do not
  modify the binary, and keep it dynamically linked so it can be replaced. We
  ship it unmodified as a prebuilt native dependency.
- **FSL-1.1-Apache-2.0 (`sentry` CLI)**: build-time only; it is not bundled into
  the application, so its source-available terms do not reach the deployed app.
- **MPL-2.0**: file-level copyleft. We do not modify those packages; if we ever
  do, the modified files must remain under MPL-2.0 and their source offered.
- **EPL-2.0**: weak copyleft on the package itself. It is used unmodified as a
  dependency; no EPL source is copied into this repository.
- **CC-BY-4.0 (`caniuse-lite`)**: attribution is retained in this document and
  the dependency notices.
- **MIT / ISC / BSD / Apache-2.0 / 0BSD / Unlicense**: retain copyright and
  permission notices; the repository `LICENSE` covers first-party code only.

## Dependency lifecycle scripts

Bun blocks dependency lifecycle scripts by default. The two blocked scripts
were reviewed:

- `@swc/core` (`postinstall`): verifies that the platform-specific native
  binding can be loaded and falls back to `@swc/wasm`. The native binding is
  installed as an optional dependency, so the script is not required; a clean
  install with scripts blocked parsed TypeScript successfully.
- `@parcel/watcher` (`install`): only builds from source when
  `npm_config_build_from_source=true`; otherwise it is a no-op. The prebuilt
  platform binding loads with the script blocked.

Neither package is added to `trustedDependencies`. An isolated-cache
`bun install --frozen-lockfile` succeeded in an empty directory with these
scripts blocked, and both modules loaded afterwards.

## Assets and data

- `caniuse-lite`: CC-BY-4.0 browser-support data (attribution retained).

## Agent skill instructions

Adapted agent skill instructions from MengTo/Skills (MIT, Copyright (c) 2026
Meng To) are recorded in `docs/AGENT-SKILLS.md`, including the pinned revision,
local modifications and update procedure. Their MIT terms match the permissive
license obligations above: retain the copyright and permission notice.

## Fonts and images

- Fonts are loaded through `next/font` from their upstream packages; see
  `src/lib/font*.ts`.
- Mock images are placeholder URLs; production deployments must supply assets
  with clear licensing.
