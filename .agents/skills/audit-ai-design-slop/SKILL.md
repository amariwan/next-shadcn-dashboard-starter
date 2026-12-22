---
name: audit-ai-design-slop
description: Evidence-backed design audit for dashboard screens and components. Use when the user asks for a design review, UX audit, anti-slop review, or accessibility review and wants findings without a speculative redesign.
metadata:
  author: MengTo (adapted for this starter)
  version: '1.0.0'
  license: MIT
  upstream: https://github.com/MengTo/Skills/blob/e822e1e038c94172ed35ecf986c81249795bb7a8/agent-skills/ui/audit-ai-design-slop/SKILL.md
---

# Audit AI Design Slop (starter adaptation)

Diagnose first, preserve direction, recommend the smallest useful removals.
Do not turn an audit into a redesign unless the user asks for one.

## Boundaries

- Do not guess whether AI made the artifact.
- Do not assign a numeric slop score.
- Do not reject a technique in isolation; a gradient, card, or animation can be intentional.
- Cite a concrete file, component, viewport, or line of copy for every finding.
- Mark anything you could not verify as unknown.
- Use `no-ai-design-slop` for the underlying quality gates.

## Audit the evidence

Inspect what is actually available:

- rendered page at narrow and wide viewports
- interaction and state changes (hover, focus, empty, loading, error)
- source, tokens, assets and copy
- console or runtime failures when they affect the experience

## Classify findings

- **Quality defect**: established usability, accessibility, content, responsive or runtime problem.
- **Slop pattern**: repeated default, decorative layer, or generated-looking convention with no useful role.

## What to flag

- decorative stacking that duplicates one job
- card/icon-heading-description repetition
- nested containers that do not express hierarchy
- restated headings, pills, eyebrows or CTA copy
- typography roles that look accidental
- motion that delays access, repeats mechanically, or ignores reduced motion
- invented proof (metrics, customers, activity)
- unclear primary actions, low contrast, clipping, overflow, overlap
- missing states, unlabeled controls, broken keyboard focus
- inconsistent spacing, radius, color or icons
- hardcoded UI strings in localized routes

## Output

```md
## Verdict

One paragraph about the dominant problems and what to remove first.

## Checked scope

- Artifact, screen, state and viewport actually inspected

## Findings

| Priority | Class        | Pattern                        | Evidence | Harm               | Remove or fix                                                        |
| -------- | ------------ | ------------------------------ | -------- | ------------------ | -------------------------------------------------------------------- |
| P1       | Slop pattern | Repeated ornamental containers | src/...  | Flattens hierarchy | Remove outer shells; keep grouping where it communicates interaction |

## Unknowns

- Important states or behavior that could not be verified
```

Priority: P0 blocks completion or is a severe accessibility/deception issue,
P1 harms comprehension or interaction, P2 repeated slop, P3 minor polish.
Return the five to eight highest-impact findings and end with the single change
that would produce the largest improvement.
