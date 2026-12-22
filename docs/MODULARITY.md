# Modularity and Application Profiles

The foundation must serve CRM, ERP, SaaS, analytics, internal tools and
administration without forking core infrastructure. This document records what
already exists, what was added, and what was deliberately rejected.

## Existing building blocks (reused, not duplicated)

| Concern                         | Existing mechanism                                               |
| ------------------------------- | ---------------------------------------------------------------- |
| Feature module manifest         | `DashboardFeature` in `src/lib/features/types.ts`                |
| Module registration             | `featureRegistry` in `src/lib/features/registry.ts`              |
| Navigation                      | `src/config/nav-config.ts` filtered by `src/hooks/use-nav.ts`    |
| Permissions                     | RBAC in `src/lib/auth/rbac.ts` and `feature.requiredPermissions` |
| Feature guard                   | `src/lib/features/guard.ts`                                      |
| Theme configuration             | `src/components/themes/theme.config.ts` + CSS theme tokens       |
| Localization namespaces         | `messages/<locale>.json` through next-intl                       |
| Module manifests and extensions | `src/lib/modules` (module schema and resolver)                   |
| Registry distribution           | `registry/` and `bun run starter`                                |

## Added: application profiles

`src/types/app.ts` defines `AppProfile` (`crm`, `erp`, `saas`, `analytics`,
`internal`, `admin`). `src/config/app-profile.ts` holds profile metadata and
reads `NEXT_PUBLIC_APP_PROFILE` (default `saas`). Features declare their profile
membership on `DashboardFeature.profiles`; `src/lib/features/profile.ts`
answers availability questions, and `use-nav` hides navigation outside the
active profile.

Properties:

- Compile-time data, no runtime plugin loader.
- One shared core: auth, routing, design system, Prisma and i18n never change per
  profile.
- Unknown or missing profile values fall back to `saas`, which is the superset of
  current defaults, so behavior is unchanged unless configured.
- Adding a domain means adding profile metadata and tagging features, not
  copying the app.
- For generated applications a profile is a composition preset: registry presets
  declare their `profiles`, and `starter create --profile <name>` resolves
  through `presetForProfile`. The registry is the single source of truth and
  `starter list` prints the mapping.

## Evaluated and rejected

| Candidate                       | Decision       | Reason                                                                                                                            |
| ------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Typed application configuration | Reuse + extend | `StarterAppConfig` and `appConfigSchema` already validate `starter.config.json`; profile config is a small typed addition         |
| Feature module manifests        | Reuse          | `DashboardFeature` and module `ModuleManifest` already exist; a third manifest format would be duplication                        |
| Module registration             | Reuse          | `featureRegistry` already provides deterministic defaults and guards                                                              |
| Navigation composition          | Reuse + preset | Profile filtering stays for the running app; new apps compose modules from the profile's registry preset instead of hiding routes |
| Permission declarations         | Reuse          | RBAC + `requiredPermissions` already covers org and system roles                                                                  |
| Feature flags                   | Reuse          | `enabled` plus profiles plus `NEXT_PUBLIC_ORGS_ENABLED` cover current needs; a flag service would be speculative                  |
| Theme configuration             | Reuse          | Theme registry and CSS tokens are already modular and contract-checked                                                            |
| Localization namespaces         | Reuse          | Existing next-intl namespaces are complete; profile-specific copy can live in `common`                                            |
| Application profiles            | Adopt          | Small typed layer enabling domain adaptation across the whole template                                                            |
| Feature scaffolding             | Reject for now | `bun run starter generate module` already scaffolds registry modules; a second Next-specific generator would duplicate it         |

## Composition rules

1. Prefer static imports and typed data over runtime discovery.
2. A feature owns its route, components, queries and profile tags.
3. Cross-feature use goes through the feature's public `index.ts`.
4. Server/client boundaries follow `src/lib/modules` and dependency-cruiser.
5. A profile may hide a feature; it never grants access. Authorization is
   enforced independently by route and API handlers, and is never derived from
   navigation visibility.

## Known limits

- A profile filters navigation only. A feature hidden by a profile is still
  reachable by URL unless the module was removed or the route enforces its own
  guard. Use the Starter CLI (`bun run starter remove <module>`) for real
  composition, and route-level RBAC for access control.
- `src/lib/features/guard.ts` provides `requireFeature`/`assertFeatureEnabled`
  for routes that want to 404 when a registry feature is disabled. All default
  features are currently enabled, so it is infrastructure for future toggles,
  not an access-control substitute.

## How to add a domain profile

1. Add the id to `APP_PROFILES` in `src/types/app.ts`.
2. Add metadata in `src/config/app-profile.ts`.
3. Tag features with `profiles` where the default (all profiles) is wrong.
4. Declare the profile on the registry preset that composes it
   (`registry/presets/*.json`), then run `bun test scripts/starter/cli.test.ts`.
5. Run `bun run test` and `bun run test:e2e` with `NEXT_PUBLIC_APP_PROFILE=<id>`.
