# Skill Evaluation

A lightweight Bun-native harness measures whether a task output satisfies the
acceptance criteria associated with a skill. It lives in
`scripts/skills-eval` and adds no dependencies.

## Representative tasks

| Task                      | Expected skills                                      | Checks                                                       |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| `crm-feature`             | `amariwan-shadcn-dashboard`, `tanstack-query`        | architecture, types, a11y, localization, tokens, deps, tests |
| `analytics-dashboard`     | `amariwan-shadcn-dashboard`, `no-ai-design-slop`     | architecture, a11y, tokens, deps                             |
| `accessible-data-table`   | `amariwan-shadcn-dashboard`, `web-design-guidelines` | architecture, types, a11y, tokens                            |
| `localized-settings-form` | `amariwan-shadcn-dashboard`, `tanstack-form`         | types, a11y, localization, tokens, tests                     |
| `reusable-theme`          | `amariwan-shadcn-dashboard`                          | theme tokens, tokens                                         |
| `audit-flawed-interface`  | `audit-ai-design-slop`, `no-ai-design-slop`          | audit report                                                 |
| `accessible-motion`       | `animation-systems`                                  | motion, tokens                                               |

## Method

Each task has two reference outputs: `good` follows the skill's guidance and
`flawed` violates it deliberately. The harness runs the same deterministic checks
against both. This validates the **instrument** (does it discriminate?) without
pretending a model run happened.

Metric mapping:

| Metric                        | Deterministic check                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| Architecture compliance       | `scanArchitecture` from `scripts/axvora/project.ts`                                   |
| Type safety                   | no `any`, `@ts-ignore`, `@ts-expect-error`                                            |
| Accessibility                 | alt text, icon-button names, clickable-div roles, input names, heading order          |
| Localization completeness     | next-intl hook present, no literal user-facing props                                  |
| Design-token compliance       | no arbitrary color/font/spacing/duration, allowed duration set, no decorative palette |
| Unnecessary dependencies      | package dependencies must stay in the task allowlist; animation/3D libraries banned   |
| Test coverage                 | at least one test file with cases and assertions                                      |
| Context and token consumption | routed `SKILL.md` bytes vs all skills; tokens approximated as bytes / 4               |

Subjective design judgments (hierarchy, taste, product truth) are **not**
scored automatically. They stay with the audit workflow in
`.agents/skills/audit-ai-design-slop`.

## Current results

`bun scripts/skills-eval/run.ts report`:

| Task                    | Good checks | Flawed checks failing | Routed skills                                  | Context saved |
| ----------------------- | ----------- | --------------------- | ---------------------------------------------- | ------------- |
| crm-feature             | 7/7         | 6/7                   | amariwan-shadcn-dashboard, tanstack-query      | 94,639 B      |
| analytics-dashboard     | 4/4         | 2/4                   | amariwan-shadcn-dashboard, frontend-design     | 100,779 B     |
| accessible-data-table   | 4/4         | 2/4                   | amariwan-shadcn-dashboard, find-skills         | 99,775 B      |
| localized-settings-form | 5/5         | 4/5                   | amariwan-shadcn-dashboard, next-best-practices | 101,200 B     |
| reusable-theme          | 2/2         | 2/2                   | amariwan-shadcn-dashboard, find-skills         | 99,775 B      |
| audit-flawed-interface  | 1/1         | 1/1                   | audit-ai-design-slop, no-ai-design-slop        | 106,403 B     |
| accessible-motion       | 2/2         | 2/2                   | animation-systems                              | 110,368 B     |

Routing loads 1-2 of 14 skills and saves roughly 95-110 KB (about 24-28k
approximate tokens) per task. Top-2 routing contains an expected skill for 7/7
tasks; all expected skills are selected in 9 of 12 expected slots (75%). The
lexical router misses secondary skills when scores tie, which is why it is a
routing aid, not an authority.

The instrument is validated: every good fixture passes every check and every
flawed fixture fails at least one.

## Agent with/without skills comparison: not run

No model provider or agent runner is available in this environment, so the
harness has **no agent outputs** to compare. No numbers are invented for that
comparison. The harness is ready to consume real outputs:

```bash
# Produce an output directory with an agent, once with and once without the skill.
bun scripts/skills-eval/run.ts check --task crm-feature --output <dir> --json
```

External runners can label runs `--with-skills` / `--without-skills` and compare
the per-check JSON. That comparison is intentionally left unexecuted rather than
fabricated.

## Limitations

- Fixtures are reference outputs written for this harness, not model outputs.
- Accessibility and localization checks are heuristics; a human review still
  covers semantics, contrast and screen-reader behavior.
- Token counts are byte approximations, not provider tokenizer counts.
- Routing is lexical over skill frontmatter; it does not read skill bodies and
  cannot understand task intent beyond term overlap.

## Commands

```bash
bun scripts/skills-eval/run.ts route
bun scripts/skills-eval/run.ts route --task accessible-motion --json
bun scripts/skills-eval/run.ts check --task reusable-theme --output <dir>
bun scripts/skills-eval/run.ts report
bun test scripts/skills-eval
```
