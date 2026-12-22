# Agent Skills

Local agent skills live in `.agents/skills/<name>/SKILL.md`. They are loaded on
demand; a skill's `description` is the trigger, so keep descriptions specific.

## Precedence

When instructions conflict, the higher entry wins:

1. `AGENTS.md` and `docs/ENGINEERING.md` (repository constraints and enforced gates).
2. Local repository skills in `.agents/skills`.
3. External or global skills available to the agent.

A skill never overrides architecture boundaries, the Bun-only workflow, strict
TypeScript, localization, accessibility, or a quality gate. If a skill
contradicts the repository, fix the skill rather than the boundary.

## Existing local skills

| Skill                         | Purpose                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `amariwan-shadcn-dashboard`   | Dashboard patterns, feature modules, tables, forms, themes, navigation |
| `next-best-practices`         | Next.js 16 App Router conventions                                      |
| `shadcn`                      | shadcn/ui component and CLI usage                                      |
| `tanstack-query`              | Server-state patterns                                                  |
| `tanstack-form`               | Form patterns                                                          |
| `vercel-react-best-practices` | React performance rules                                                |
| `vercel-composition-patterns` | Component composition APIs                                             |
| `web-design-guidelines`       | Web interface review checklist                                         |
| `frontend-design`             | Distinctive interface direction                                        |
| `find-skills`                 | Discover external skills                                               |
| `skill-creator`               | Author and evaluate skills                                             |
| `no-ai-design-slop`           | Passive design-quality gate (adapted from MengTo)                      |
| `audit-ai-design-slop`        | Evidence-backed design audit (adapted from MengTo)                     |
| `animation-systems`           | Product-grade motion rules (adapted from MengTo)                       |

The `kiranism-shadcn-dashboard` reference pack was consolidated into
`amariwan-shadcn-dashboard/references` because it had no `SKILL.md` and duplicated
the same dashboard domain.

## Repository audit corrections

Verified during the skills audit and fixed in place:

- `components.json` pointed at `app/globals.css` and `radix` icons. The app uses
  `src/styles/globals.css` and `@tabler/icons-react`, so both fields were corrected.
- `amariwan-shadcn-dashboard` referenced Clerk and non-localized
  `src/app/dashboard` paths. It now describes Auth.js sessions and
  `src/app/[locale]/dashboard`.
- `kiranism-shadcn-dashboard` had five reference guides but no `SKILL.md`, so it
  could never load. The guides were moved under the amariwan skill's
  `references/` and their stale chart paths were corrected.

## MengTo/Skills provenance

Upstream: https://github.com/MengTo/Skills

Pinned revision: `e822e1e038c94172ed35ecf986c81249795bb7a8` (2026-12-21).
License: MIT, Copyright (c) 2026 Meng To. The upstream license text is
reproduced in `docs/PROVENANCE.md` obligations through the MIT terms already
retained by this repository; keep the copyright notice when redistributing.

Only `SKILL.md` instructions were adapted. Demos, articles, HTML and assets were
not imported. No upstream script is executed. Each adapted skill keeps the
upstream MIT `LICENSE.txt`, and `bun run skills:check` fails an adapted skill
that drops it or pins a floating upstream revision.

| Local skill            | Upstream path                                        | Local modification                                                                                                         | Decision |
| ---------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- |
| `no-ai-design-slop`    | `agent-skills/ui/no-ai-design-slop/SKILL.md`         | Rewritten for the starter's design tokens, shadcn primitives, locale routes, Bun gates; removed generic catalog references | Adapt    |
| `audit-ai-design-slop` | `agent-skills/ui/audit-ai-design-slop/SKILL.md`      | Compact dashboard audit, repository evidence requirements, localization check                                              | Adapt    |
| `animation-systems`    | `agent-skills/web-design/animation-systems/SKILL.md` | Replaced GSAP/Framer guidance with the installed `motion` package, repo reduced-motion policy and dashboard constraints    | Adapt    |

### Evaluated but not adopted

| Candidate                      | Why                                                                                                                                                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui/design-first-ui-prompting` | Useful prompt skeleton, but it targets standalone design/image generation. It overlaps `frontend-design` and does not affect this codebase workflow. Keep as an upstream reference only.                                                                             |
| `web-design/beautiful-shadows` | The exact arbitrary Tailwind shadow utilities would bypass the design system's shadow tokens and encourage hardcoded values. The principle (layered neutral elevation, one strength per state) is already covered by `no-ai-design-slop`; do not copy the utilities. |

Additional MengTo skills were not imported. Most target WebGL, game, film,
3D or standalone landing-page generation, which conflict with the dashboard's
performance and dependency constraints.

## Update procedure

1. Read the upstream `SKILL.md` at a new pinned commit; do not bulk-import.
2. Diff it against the local adaptation.
3. Update only rules that still fit this repository; keep project-specific
   sections and the precedence rule.
4. Update the pinned revision and modification notes in this document.
5. Run `bun run skills:check`, `bun run docs:check` and `bun run check`.

## Routing and evaluation

`bun run skills:route` ranks skills lexically from their `description` metadata
without loading skill bodies. On the seven representative tasks it selects 1-2
of 14 skills and saves roughly 95-110 KB of context per task. Routing is an aid,
not an authority: the agent remains responsible for loading the right skill.

`bun run skills:eval` validates the evaluation instrument against paired good
and flawed reference outputs. The with/without-agent comparison is documented
as not executed in `docs/SKILL-EVALUATION.md`; no model run is fabricated.
