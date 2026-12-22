<h1 align="center">Next.js Shadcn Dashboard Starter</h1>

<div align="center">A modular, production-grade application foundation for SaaS, CRM, ERP, analytics, admin and internal tools.</div>

<br />

<div align="center">
  <a href="https://github.com/amariwan/next-shadcn-dashboard-starter"><strong>GitHub</strong></a>
</div>
<br />
<div align="center">
</div>

<p align="center">
  <a href="https://github.com/amariwan/next-shadcn-dashboard-starter/stargazers"><img src="https://img.shields.io/github/stars/amariwan/next-shadcn-dashboard-starter?style=social" alt="GitHub stars" /></a>
  <a href="https://github.com/amariwan/next-shadcn-dashboard-starter/network/members"><img src="https://img.shields.io/github/forks/amariwan/next-shadcn-dashboard-starter?style=social" alt="Forks" /></a>
  <a href="https://github.com/amariwan/next-shadcn-dashboard-starter/blob/master/LICENSE"><img src="https://img.shields.io/github/license/amariwan/next-shadcn-dashboard-starter" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js" />
</p>

## Overview

This project is a reusable application foundation, not a finished business application. It provides the shared infrastructure most dashboard products need, while keeping product identity, navigation, features and configuration replaceable.

It is designed to be adapted to many domains without forking the core:

- SaaS and multi-tenant products
- CRM and ERP systems
- Analytics and reporting tools
- Internal operations and admin panels
- Future application domains through feature modules and application profiles

The project keeps its own name and identity: **next-shadcn-dashboard-starter**. It does not impose a product brand, business model or mandatory design system.

## Foundation principles

- **Brand-neutral by default.** Themes, tokens and layout are customizable; no product-specific identity is required.
- **Modular.** Features own their routes, components, queries, permissions and tests.
- **Profile-driven.** One shared core can present different feature sets for SaaS, CRM, ERP, analytics, internal tools or administration.
- **Source-owned.** Modules are copied into the application from a shadcn-compatible registry, so every line can be read and changed.
- **Build-time composition.** No runtime plugin loader, custom router or module federation.
- **Production-minded.** Strict TypeScript, architecture rules, security checks, accessibility tests and a full Bun-based release gate.

## Tech stack

- [Next.js 16](https://nextjs.org) App Router
- React 19 and TypeScript
- [shadcn/ui](https://ui.shadcn.com) on Radix UI
- Tailwind CSS v4
- Auth.js (NextAuth) v5
- Prisma with SQLite for local development
- TanStack Query, Table and Form
- nuqs for URL state
- Zustand for local state
- Zod for validation
- Recharts for charts
- next-intl for localization
- OxLint and Oxfmt
- Bun for installs, scripts and tests
- Playwright for browser and accessibility tests

## What is included

- Responsive dashboard shell with sidebar, header, command palette and breadcrumbs
- Authentication, session handling and RBAC-aware navigation
- Data tables with server prefetch, URL state, filtering, sorting and pagination
- Product, user, workspace and audit-log feature modules
- Forms, charts, kanban, chat and notification examples
- Multiple themes and light/dark modes
- Feature registry with application profiles
- Optional shadcn-compatible module registry and CLI
- Strict engineering checks for architecture, security, licenses, docs, skills and design contracts

## Architecture

```plaintext
src/
├── app/                    # Next.js App Router entrypoints
│   ├── [locale]/           # Localized application routes
│   └── api/                # API routes
├── components/             # Shared UI, layout, themes and command palette
│   └── ui/                 # shadcn/Radix design-system primitives
├── config/                 # Navigation, app profiles, infobar and table config
├── features/               # Feature modules with their own routes, data and UI
├── hooks/                  # Shared hooks
├── i18n/                   # Routing, messages and locale direction
├── lib/                    # Server/shared infrastructure and module system
├── styles/                 # Global CSS, tokens and themes
└── types/                  # Shared TypeScript types
```

Cross-feature imports go through each feature's public `index.ts`. Design-system primitives never import features or app code. The module system lives in `src/lib/modules` and the optional CLI in `scripts/starter`.

## Getting started

Requirements: **Bun** and a recent Node.js runtime for Next.js.

```bash
git clone https://github.com/amariwan/next-shadcn-dashboard-starter.git
cd next-shadcn-dashboard-starter
bun install
cp env.example.txt .env.local
```

Set at least:

```bash
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3000
DATABASE_URL=file:./prisma/dev.db
```

Then prepare the database and run the app:

```bash
bun run db:init   # create prisma/dev.db from the contract and seed demo data
bun run dev
```

The repository does not ship a database. `bun run db:init` applies the checked-in migrations and seed to `prisma/dev.db` (ignored by git); point `DATABASE_URL` elsewhere to use a different file or database.

Open <http://localhost:3000>; the app redirects to your locale (for example `/en`).

## Application profiles

`NEXT_PUBLIC_APP_PROFILE` selects the navigation preset for a domain:

```bash
NEXT_PUBLIC_APP_PROFILE=saas   # crm | erp | saas | analytics | internal | admin
```

A profile decides which features appear in the sidebar and command palette of this running app, and it resolves to a composition preset when you scaffold a new one:

```bash
bun run starter create ../my-app --profile crm
```

Profiles are presentation and composition, never authorization: a profile can hide a feature but never grant access to one. Route and API handlers keep enforcing authentication and RBAC on their own.

See [docs/MODULARITY.md](docs/MODULARITY.md) for the profile model and composition rules.

See [docs/MODULARITY.md](docs/MODULARITY.md) for the profile model and composition rules.

## Optional module system

The registry and CLI are optional distribution tooling on top of the starter:

```bash
bun run starter list
bun run starter add billing
bun run starter remove billing
bun run starter upgrade
bun run starter generate
bun run starter doctor
```

The CLI plans, installs, removes, upgrades, migrates and validates source-owned modules. It writes static imports, route files and provider wrappers at build time. See [docs/MODULE-SYSTEM.md](docs/MODULE-SYSTEM.md) for manifests, registry format, extension precedence, state and migration safety.

If you do not need module distribution, the application runs without the registry or CLI.

## Customization

- **Branding and navigation:** edit `src/config/nav-config.ts`, the app metadata in `src/app/[locale]/layout.tsx`, and the assets under `public/`.
- **Design system:** edit tokens in `src/styles/theme.css` and `src/styles/themes/*.css`; register themes in `src/components/themes/theme.config.ts`.
- **Features:** enable, remove or add feature modules under `src/features`.
- **Application profile:** set `NEXT_PUBLIC_APP_PROFILE` or add a profile in `src/types/app.ts` and `src/config/app-profile.ts`.
- **Data and business logic:** replace the example Prisma models, API routes and feature queries with your own.
- **Modules:** add registry items and manifests under `registry/`, then install them with the CLI.

## Starting a new project

Composition is handled by the Starter CLI; there is no clone-and-clean script to maintain.

```bash
bun run starter create ../my-app --profile saas   # or --preset preset-minimal
bun run starter list                             # modules, presets and profile mappings
bun run starter remove billing                   # remove a module without touching customized files
```

`--profile` resolves to a registry preset, so an application profile is a real composition choice rather than a navigation filter. If the registry has no preset for a domain yet, pass `--preset` directly or add modules with `--module a,b`.

The foundation itself still contains demo features (forms, elements, chat, kanban, notifications, extra themes, Sentry). Generated applications only receive the modules their preset selects; if you are working from a clone instead of the CLI, delete the demo folders you do not need and run `bun run check`.

## Quality gates

Bun is the only package manager and runtime for scripts.

```bash
bun run lint:strict
bun run typecheck
bun run test
bun run test:e2e
bun run arch
bun run design:check
bun run skills:check
bun run check          # full release gate
```

`bun run check` covers formatting, strict linting, rule coverage, workflow/lifecycle/license/docs/skills/design-contract checks, type checking, architecture, dead code, Bun tests and a production build.

## Deployment

The project supports standard Next.js deployment and includes Dockerfiles for Node.js and Bun.

For Docker, pass the runtime configuration your deployment needs:

```bash
docker build -t next-shadcn-dashboard .

docker run -d -p 3000:3000 \
  -e NEXTAUTH_SECRET=your-secret-here \
  -e NEXTAUTH_URL=http://localhost:3000 \
  -e DATABASE_URL=file:./prisma/dev.db \
  --restart unless-stopped \
  --name next-shadcn-dashboard \
  next-shadcn-dashboard
```

Set `BUILD_STANDALONE=true` when building for Docker or self-hosting. See the [Next.js deployment documentation](https://nextjs.org/docs/app/getting-started/deploying) for other targets.

## License

MIT. See [LICENSE](LICENSE).
