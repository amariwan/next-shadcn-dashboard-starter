## Verdict

The notifications screen stacks three competing card treatments and hides the only useful action behind an unlabeled icon. Remove the nested shells first; hierarchy improves before any restyling.

## Checked scope

- `src/features/notifications/components/notifications-page.tsx`
- `src/components/ui/notification-card.tsx`
- light desktop and narrow viewport

## Findings

| Priority | Class | Pattern | Evidence | Harm | Remove or fix |
| --- | --- | --- | --- | --- | --- |
| P1 | Quality defect | Icon-only action has no accessible name | `notifications-page.tsx:42` renders a bare check button | Keyboard and screen-reader users cannot tell what it does | Add a visible label or `aria-label` |
| P1 | Slop pattern | Nested card shells | `notification-card.tsx:82` wraps content in three rounded containers | Flattens hierarchy and adds noise | Remove the outer shells, keep one grouping |
| P2 | Quality defect | Mixed header casing | `users-table/columns.tsx` uses `PHONE` next to `Name` | Looks accidental | Use one casing convention |

## Recommendation

The largest improvement is removing the nested card shells; it clarifies hierarchy immediately and needs no new design.
