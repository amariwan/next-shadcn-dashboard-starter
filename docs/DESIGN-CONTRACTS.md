# Design Contracts

The dashboard keeps one visual language across ten themes. These contracts say
what is shared, what may vary, and what is enforced automatically.

Sources of truth:

- Theme tokens: `src/styles/themes/*.css` (light and `.dark` blocks, plus `@theme inline`).
- Global CSS: `src/styles/globals.css` and `src/styles/theme.css`.
- Primitives and variants: `src/components/ui` (shadcn/ui on Radix, CVA variants).
- Machine contract: `design-contracts.json`, checked by `bun run design:check`.

## Typography

- Font roles are `--font-sans`, `--font-serif` and `--font-mono`; every theme
  declares all three. Pages use `font-sans` by default, `font-mono` for code and
  identifiers, and the serif token only for editorial surfaces.
- Sizes come from the Tailwind scale. Arbitrary `font-[...]` families are
  rejected. Arbitrary text sizes are allowed only for dense metadata and are
  reviewed manually.
- Themes may change the family; layouts must not assume a specific font.

## Semantic colors

- Components use semantic utilities (`bg-background`, `text-muted-foreground`,
  `border-border`, `text-destructive`, `bg-chart-1`, `sidebar-*`). Raw palette
  colors are reserved for brand marks and chart internals.
- Every theme must declare the required tokens and map them through
  `@theme inline` (`--color-background: var(--background)`, ...). Missing tokens
  and broken mappings fail `design:check`.
- Arbitrary color values (`bg-[#fff]`) are rejected outside the vendored
  `src/components/ui` allowlist, the theme metadata in
  `src/app/[locale]/layout.tsx`, the color-input demo, and the GitHub brand marks.

## Spacing

- Use the Tailwind spacing scale, which is driven by each theme's `--spacing`.
  Do not assume 4px: a theme may change the rhythm.
- Arbitrary spacing (`p-[13px]`) is rejected outside vendored primitives.
- Information density is a manual contract: dashboards favor compact rows,
  clear grouping and one primary action per region.

## Elevation

- Elevation comes from `--shadow-*` tokens rendered through `shadow-xs` ...
  `shadow-2xl`. One elevation per component state.
- Arbitrary shadows are rejected outside vendored primitives. Borders are
  preferred over shadows for dense tables and forms.

## Motion

- Allowed duration tokens: 100, 150, 200, 300, 500, 1000 ms. Hover/press uses
  100-200 ms, UI state 200-300 ms, larger transitions 300-500 ms.
- Animate `transform` and `opacity`. Do not animate layout properties.
- `@media (prefers-reduced-motion: reduce)` is mandatory in `globals.css`; it
  collapses non-essential animation while keeping content visible.
- Motion must explain state, hierarchy or continuity. Decorative loops are
  rejected. See `.agents/skills/animation-systems`.

## Component variants

- `src/components/ui` owns variants through CVA. Features compose primitives;
  they do not fork them for a one-off look.
- A new variant needs a repeated use case, not a single screen.
- Variants must cover hover, focus-visible, disabled, invalid and selected states
  where the control supports them.

## Responsive behavior

- Breakpoints are the Tailwind defaults: `sm`, `md`, `lg`, `xl`, `2xl`. Custom
  `min-[...]`/`max-[...]` breakpoints are rejected.
- The shell collapses the sidebar on mobile, tables scroll or hide low-priority
  columns, and popovers fit the viewport.
- Visual candidates cover desktop and mobile for landing, sign-in, navigation
  and data tables (`bun run visual:update`).

## Accessibility

- Automated: axe WCAG 2.1 A/AA on public pages, keyboard focus smoke test, and
  authenticated browser suites (`bun run test:e2e`).
- Manual: heading order, meaningful labels, focus order, contrast in every
  theme, reduced motion, and screen-reader announcements for live state.
- Interactive icons need an accessible name; decorative icons are `aria-hidden`.
- Do not rely on hover for essential information.

## Information density

Dashboard density is intentional: compact tables, short labels, secondary
metadata in muted text, and one clear primary action. The contract is reviewed
visually, not enforced by a linter.

## Enforcement summary

| Contract                                     | Automated | Where                      |
| -------------------------------------------- | --------- | -------------------------- |
| Theme tokens and mappings                    | Yes       | `design:check`             |
| Motion durations and reduced motion          | Yes       | `design:check`             |
| Arbitrary font/spacing/color/elevation       | Yes       | `design:check`             |
| Custom breakpoints                           | Yes       | `design:check`             |
| Architecture boundaries                      | Yes       | `bun run arch`             |
| Accessibility (automated subset)             | Yes       | `bun run test:e2e`         |
| Component variants, hierarchy, density, copy | Manual    | Review + visual candidates |

Changing a contract means changing `design-contracts.json`, this document and
the negative fixtures in `scripts/design-contracts.test.ts` together.
