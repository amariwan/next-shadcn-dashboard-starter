<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Engineering rules

- **Bun only.** Never use npm, npx, Yarn or pnpm. CI installs with `bun install --frozen-lockfile`.
- **One gate to rule them:** `bun run check` runs formatting, strict lint, types, architecture, dead code, tests and the production build. Individual scripts are in `package.json`.
- **Read `docs/ENGINEERING.md`** before changing tooling, architecture, lint policy, CI or security configuration.
- **No silent exceptions.** Any lint suppression, rule override or skipped check must be recorded in the exception register in `docs/ENGINEERING.md` with a reason, owner and review date.
- **Types:** strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`. No `any`, no non-null assertions to silence errors, no unhandled promises.
- **Rendering:** Server Components by default; `'use client'` only at interactive boundaries; static rendering wherever possible; preserve static-export compatibility.
- **Boundaries:** enforced in `.dependency-cruiser.cjs` (features never import each other, shared UI never imports features or app, lib never imports features or app). Keep `src/components/ui` free of app/domain imports.
- **Dead code:** `knip.json` is the source of truth for entries and intentional ignores. Do not add ignores without a reason in `docs/ENGINEERING.md`.
