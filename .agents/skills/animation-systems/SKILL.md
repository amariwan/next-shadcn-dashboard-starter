---
name: animation-systems
description: Product-grade motion for dashboard UI. Use when adding transitions, micro-interactions, loading states, popovers, drawers, or page reveals, and when auditing motion for performance, accessibility, or reduced-motion support.
metadata:
  author: MengTo (adapted for this starter)
  version: '1.0.0'
  license: MIT
  upstream: https://github.com/MengTo/Skills/blob/e822e1e038c94172ed35ecf986c81249795bb7a8/agent-skills/web-design/animation-systems/SKILL.md
---

# Animation Systems (starter adaptation)

Motion must explain hierarchy, confirm action, guide attention, maintain
continuity, or add polish. If it does none of those, delete it.

## Repository context

- `motion` (Framer Motion successor) is already a dependency. Do not add GSAP,
  Anime, Lottie, or a second animation library.
- Tailwind 4 + `tw-animate-css` are available. Prefer CSS transitions for simple
  hover, focus, and state changes.
- shadcn/Radix primitives already provide enter/exit motion for dialogs,
  popovers, sheets, dropdowns and tooltips. Do not re-animate them.
- Respect the theme system in `src/styles/themes`. Motion should work in every
  theme and both color modes.
- Global reduced-motion fallback lives in `src/styles/globals.css`.

## Defaults

Durations:

- micro feedback (hover, press): 120–200ms
- UI state (toggle, tab, select): 180–260ms
- popover, toast, tooltip: 220–320ms
- section entrance: 400–800ms
- hero sequence: 800–1600ms

Easing: one small shared set. Ease-out entering, ease-in exiting, gentle settle
for emphasis. No bounce or elastic in product UI.

Stagger: 40–90ms per element, less on mobile.

## Dashboard patterns

- Prefer opacity + small translate (12–24px) for entrance.
- Animate `transform` and `opacity`; never animate width, height, top or left for
  layout.
- Do not animate table rows on every filter change; use skeleton or progress
  states instead.
- Keep navigation, reading positions and form controls stable.
- Popovers/toasts: scale 0.98 → 1 + fade.
- Loading: use existing `Skeleton`/`Spinner`; avoid infinite decorative loops.

## Accessibility (non-negotiable)

- Honor `prefers-reduced-motion`: content stays visible, motion becomes instant
  or a short opacity change, scroll effects are disabled.
- Never autoplay looping motion behind text.
- Keep focus indicators and do not move the focused element.
- Motion must not be the only signal for state.

## Performance

- Clamp device pixel ratio in canvases (there are none today; do not add one
  without a functional reason).
- Avoid animated blur/shadows on large surfaces.
- Do not measure layout every frame.
- Test with a production build when motion affects interaction.

## Output when asked to add motion

Return: motion goal, token values, choreography beats, implementation notes,
reduced-motion behavior, and the smallest code recipe (CSS or `motion`).
