---
name: no-ai-design-slop
description: Passive design-quality gate for dashboard UI work. Use when creating, revising, or reviewing pages, components, tables, forms, dialogs, navigation, or empty states so generic defaults do not creep into the existing design direction.
metadata:
  author: MengTo (adapted for this starter)
  version: '1.0.0'
  license: MIT
  upstream: https://github.com/MengTo/Skills/blob/e822e1e038c94172ed35ecf986c81249795bb7a8/agent-skills/ui/no-ai-design-slop/SKILL.md
---

# No AI Design Slop (starter adaptation)

Act as a passive quality gate during UI work. Keep the starter's design direction and the
dashboard's useful density; catch reflexive choices before they compound.

## Repository context

- Design tokens and themes live in `src/styles/globals.css`, `src/styles/theme.css`
  and `src/styles/themes/*.css`. Use existing tokens; never hardcode a new palette.
- Primitives come from `src/components/ui` (shadcn/ui on Radix). Compose them;
  do not fork them for a visual tweak.
- Layout shell: `src/components/layout`. Feature UI: `src/features/<name>`.
- Routes are locale-prefixed under `src/app/[locale]`. Use `@/i18n/navigation`
  for router calls.
- The stack is Bun + Next.js 16 App Router + React 19 + Tailwind 4. Do not add a
  UI, animation, or styling dependency to solve a design problem.

## Core judgment

Slop is a choice made by reflex, not a color or a component. Treat a choice as
suspect when several of these are true:

- it could be pasted into an unrelated product unchanged
- it repeats a familiar generated-design pattern
- it conflicts with the design tokens or nearby screens
- it communicates no state, action, hierarchy, or brand meaning
- it competes with content or makes the dashboard harder to scan

## Gates for dashboard work

Before keeping a choice, check:

1. **System**: does it use existing type, spacing, radius, color, icon and motion
   language?
2. **Hierarchy**: is the primary action or metric obvious without decorative
   labels?
3. **Density**: does it help a user scan a table, form, or detail panel faster?
   Dashboards fail by being too airy as often as too dense.
4. **States**: are loading, empty, error, disabled, selected, hover and focus
   states present when the flow needs them?
5. **Accessibility**: are contrast, labels, keyboard order, focus visibility and
   reduced motion handled?
6. **Product truth**: no invented metrics, customers, activity or testimonials.
7. **Responsive behavior**: check narrow and wide viewports; no clipped popovers,
   overflowing tables or overlapping text.

## Removal test

For every suspect element:

1. Name it precisely (eyebrow, nested card, glow, icon tile, fake metric).
2. State the job it performs.
3. Remove it mentally. If clarity improves and nothing is lost, delete it.
4. If something is lost, make the smallest correction using the existing system.
5. Add a replacement only when the interface needs one.

## Project-specific defaults to avoid

- stacking glow + gradient + glass + border + shadow on one surface
- turning every dashboard block into an identical rounded card
- decorative icons or pills that restate the heading
- oversized hero typography inside dense admin views
- new colored shadows or gradients when a token exists
- motion that delays reading or ignores `prefers-reduced-motion`
- hardcoded strings in features (use `next-intl` messages)

## Verification

- Run the relevant gate: `bun run lint:strict`, `bun run typecheck`,
  `bun run test`, and browser checks when behavior changed.
- Inspect the rendered result at relevant viewports, not only the source.
- Report material removals or corrections and why they improved the design.
