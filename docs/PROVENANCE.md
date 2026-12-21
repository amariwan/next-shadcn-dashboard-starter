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

## Runtime and build dependencies

Licenses are checked automatically by `bun run licenses:check`
(`scripts/check-licenses.mjs`). Permissive and weak-copyleft licenses
(MPL/EPL/LGPL) are accepted for unmodified dependencies; strong copyleft,
source-available and unknown licenses require an explicit reviewed entry in the
script and in the exception register in `docs/ENGINEERING.md`.

Current reviewed entries:

- `@img/sharp-libvips-*`: LGPL-3.0-or-later, unmodified prebuilt native binary,
  dynamically linked.
- `sentry` (CLI): FSL-1.1-Apache-2.0, build-time tool only, not distributed.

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

## Fonts and images

- Fonts are loaded through `next/font` from their upstream packages; see
  `src/lib/font*.ts`.
- Mock images are placeholder URLs; production deployments must supply assets
  with clear licensing.
