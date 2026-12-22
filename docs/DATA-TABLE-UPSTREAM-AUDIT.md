# Data Table Upstream Audit

Status: completed for the DataTable surface on 2026-12-22.

This document records the source-level comparison between this repository's
DataTable and the upstream projects named in the task. It is the reference for
future updates; it is not a registry installation log.

## Pinned sources

Source snapshots were shallow-cloned into a temporary directory and inspected
at these revisions. They are not committed to this repository.

| Source             | Pinned revision                            | License | Relevant package facts                                                                                     |
| ------------------ | ------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `sadmann7/tablecn` | `602dbfaa1cb9b3d70781183b72e522f3e513781d` | MIT     | `@tanstack/react-table@^9.2.4`, `nuqs@^2.10.1`, `@tanstack/react-virtual@^3.14.13`, Radix/Base UI variants |
| `sadmann7/diceui`  | `2964ab06a73a244787e94a4d96f1d69ef7259a83` | MIT     | Same component family and author as tablecn; docs registry mirrors the Radix/Base UI component sources     |
| `TanStack/table`   | `ae7613cf674598401e0ae40d4c87fc3f174b2aeb` | MIT     | Installed locally as `@tanstack/react-table` and `@tanstack/table-core` `9.3.4`                            |
| `TanStack/virtual` | `8fdfad5ea9277a2fde2627e2b165068e69a27f6f` | MIT     | `@tanstack/react-virtual@3.15.4` at that revision; peer React/React DOM `>=16.8`; not installed here       |
| `47ng/nuqs`        | `edaa1446d000887b10f41d43e9f72b7191e19daa` | MIT     | Installed locally as `nuqs@2.10.3`; peer Next `>=14.2`, React `>=18.2`                                     |

The task linked `github.com/diceui/diceui`; that repository does not exist. The
public DiceUI source is `sadmann7/diceui`, maintained by the same author as
tablecn.

## Compatibility baseline

- TanStack Table: `9.3.4` locally. The upstream pinned revisions target v9
  (`^9.2.4`), so the APIs are semver-compatible. No v8-to-v9 bridge is needed.
- React: v9 adapter requires React 18 or newer; this app already satisfies it.
- URL state: `nuqs@2.10.3` locally versus `^2.10.1` upstream; compatible.
- Primitives: this repository uses shadcn/Radix and Tabler icons. Upstream
  Radix variants are the compatible reference; Base UI variants were not used.
- Localization: this repository uses next-intl. Upstream component defaults are
  English strings, so wholesale copying would regress localization.

## Existing implementation provenance

The local components share names and API shape with the tablecn/DiceUI
DataTable family (`DataTable`, `DataTableToolbar`, `DataTableColumnHeader`,
`useDataTable`, `DataTablePagination`). They are locally simplified and are not
byte-identical to the pinned upstream HEAD files. No whole application or
registry was copied. Logic adapted from upstream in this pass is listed under
[Implemented adaptations](#implemented-adaptations).

## Feature matrix: existing DataTable surfaces

Legend:

- **TC** = `tablecn/src/registry/bases/radix/components/data-table/`
- **DU** = `diceui/docs/registry/bases/radix/components/data-table/`
- TST = TanStack Table v9 compatibility.
- "No new deps" means the local component already uses packages present in
  `package.json`.

| Surface                         | Existing implementation                                              | Available upstream implementation                                     | Dependency requirements                                         | TST           | Accessibility / localization                                                                                               | Decision |
| ------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- |
| `table.tsx` primitives          | Local shadcn-style table primitives with app tokens                  | `tablecn/src/registry/bases/radix/ui/table.tsx`; same shadcn baseline | No new deps                                                     | N/A (HTML)    | Local `data-slot` hooks; upstream is equivalent                                                                            | Retain   |
| `data-table.tsx`                | Rows, pinned cells, empty state, pagination, action-bar slot         | `TC/data-table.tsx` (418 lines); `DU/data-table.tsx`                  | No new deps for adapted parts                                   | v9 compatible | Upstream adds row-header semantics, Escape selection clearing, visible-selection gating, pinned hover/selected backgrounds | Adapt    |
| `data-table-toolbar.tsx`        | Inline filters by column meta; reset; view options                   | `TC/data-table-toolbar.tsx` (248 lines)                               | Upstream depends on `Subscribe`, `InputGroup`, config utilities | v9 compatible | Upstream supports global filter and join operator; local is simpler and already localized                                  | Retain   |
| `data-table-column-header.tsx`  | Dropdown with single-column sort and hide                            | `TC/data-table-column-header.tsx` (202 lines)                         | No new deps for adapted parts                                   | v9 compatible | Upstream adds multi-sort, sort rank handling, `bdi` truncation, RTL spacing                                                | Adapt    |
| `data-table-pagination.tsx`     | Page indicator, rows-per-page, first/prev/next/last navigation       | `TC/data-table-pagination.tsx` (218 lines)                            | No new deps                                                     | v9 compatible | Upstream adds selection status and includes the current page size in options                                               | Retain   |
| `data-table-view-options.tsx`   | Command-based column visibility menu                                 | `TC/data-table-view-options.tsx` (109 lines) using DiceUI `Faceted`   | Upstream needs the `Faceted` primitive                          | v9 compatible | Local Command menu is functionally equivalent, lighter, and now localized                                                  | Retain   |
| `data-table-faceted-filter.tsx` | Radix Command multi-select filter                                    | `TC/data-table-faceted-filter.tsx` (183 lines)                        | No new deps locally                                             | v9 compatible | Local nested interactive elements were removed; localized empty/reset copy                                                 | Retain   |
| `data-table-date-filter.tsx`    | Calendar popover for date and date range                             | `TC/data-table-date-filter.tsx` (235 lines)                           | No new deps locally                                             | v9 compatible | Local reset is in the popover; calendar is Radix/shadcn                                                                    | Retain   |
| `data-table-slider-filter.tsx`  | Min/max range slider with numeric inputs                             | `TC/data-table-slider-filter.tsx` (352 lines)                         | No new deps locally                                             | v9 compatible | Local labels and clear action are localized                                                                                | Retain   |
| `data-table-skeleton.tsx`       | Table and pagination skeleton                                        | `TC/data-table-skeleton.tsx` (123 lines)                              | No new deps                                                     | N/A           | Purely visual                                                                                                              | Retain   |
| `use-data-table.ts`             | nuqs-backed server pagination, sorting, filtering; controlled slices | `TC/hooks/use-data-table.ts` (381 lines)                              | Upstream adds config/parser utilities                           | v9 compatible | Upstream supports server/client modes, global filter, join operator, URL key config                                        | Adapt    |
| `lib/data-table.ts`             | Pinning styles and filter-operator helpers                           | `tablecn/src/registry/bases/radix/lib/data-table-utils.ts`            | No new deps                                                     | v9 compatible | Logical `start`/`end` pinning styles                                                                                       | Adapt    |
| `types/data-table.ts`           | App aliases, `ColumnMeta` augmentation, filter types                 | `tablecn/src/registry/bases/radix/lib/data-table-types.ts`            | No new deps                                                     | v9 compatible | v9 three-parameter `ColumnMeta`                                                                                            | Retain   |

## Feature matrix: upstream-only candidates

| Capability                    | Upstream source                                              | Requirement / compatibility                                                                              | Decision                    |
| ----------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------- |
| Advanced filter menu          | `TC/data-table-filter-menu.tsx` (879 lines)                  | Needs `@dnd-kit/*`, `sortable`, `faceted`, `useDirection`, config/parser utilities, and dictionary types | Reject for now              |
| Command-based filter menu     | `TC/data-table-command-filter-menu.tsx` (989 lines)          | Same dependency family as the filter menu plus Command primitives                                        | Reject for now              |
| Multi-column sorting menu     | `TC/data-table-sort-menu.tsx` (479 lines)                    | Needs `sortable`, direction, and config utilities                                                        | Adapt minimal behavior only |
| Advanced toolbar              | `TC/data-table-advanced-toolbar.tsx` (70 lines)              | Pairs with the filter menu and global/join state                                                         | Reject for now              |
| Row selection column          | `TC/data-table-select-column.tsx` (128 lines)                | Needs row-selection state and a bulk action surface                                                      | Reject for now              |
| Actions column helper         | `TC/data-table-actions-column.tsx` (71 lines)                | Needs row actions and selection                                                                          | Reject for now              |
| Range filter                  | `TC/data-table-range-filter.tsx` (164 lines)                 | Duplicates the existing slider/date range controls for current data                                      | Reject                      |
| Virtualized DataTable         | `@tanstack/react-virtual` (upstream dependency)              | New runtime dependency; current tables paginate at 10 rows                                               | Reject for DataTable        |
| Editable DataGrid             | `TC/hooks/use-data-grid.ts` plus `TC/components/data-grid/*` | Large surface: paste, editing, row management, keyboard model, virtualization, context menus             | Optional, not adopted now   |
| Column resizing / ordering    | DataGrid upstream                                            | Not part of the upstream DataTable; spreadsheet-style interaction                                        | Reject for DataTable        |
| Global filter / join operator | `TC/hooks/use-data-table.ts`                                 | No current product requirement; would add URL keys and parser config                                     | Reject for now              |
| URL state management          | `47ng/nuqs` (already installed)                              | Already used by `use-data-table.ts`                                                                      | Retain and improve          |

## Implemented adaptations

These are the only upstream-derived changes made in this pass.

1. **Multi-column sorting** (`data-table-column-header.tsx`), adapted from
   `TC/data-table-column-header.tsx`:
   - Uses native `column.getCanMultiSort()`, `column.getSortIndex()` and
     `column.table.setSorting()`.
   - Appends a new sort instead of replacing when multi-sort is enabled.
   - Shows the sort rank when more than one sort is active.
2. **DataTable accessibility and selection behavior** (`data-table.tsx`),
   adapted from `TC/data-table.tsx`:
   - The first accessor column renders as a row header (`th scope="row"`).
   - Escape clears the visible selected rows.
   - The action bar appears only when a visible row is selected.
   - Pinned cells keep an opaque background and match row hover/selected states.
3. **URL state correctness** (`use-data-table.ts`), adapted from
   `TC/hooks/use-data-table.ts`:
   - Clamps the page to the available page count.
   - Resets to page 1 when sorting changes.
   - Resets to page 1 when page size changes.
   - Uses TanStack's `functionalUpdate` instead of reimplementing updater
     resolution.
4. **Localization** of the adapted table strings with next-intl in the new
   `table` message namespace.
5. **Direction-aware layout** (`data-table.tsx`): the scroll area receives the
   locale direction so Radix does not force LTR content inside an RTL page.

## Local fixes in the 2026-12-22 pass

These are not upstream-derived; they correct defects found while validating the
surface in a browser.

1. **Sticky header correctness** (`data-table.tsx`): the header was sticky at
   `top-14` even in content-sized mode. Once the wrapper becomes a horizontal
   scroll container (narrow viewports), that wrapper is also the sticky
   containing block, so the header was pushed over the first rows; the offset
   also assumed the desktop 56px app header while the mobile header is 64px.
   The header is now sticky only inside an explicitly bounded (`maxHeight`)
   scroll region, where `top-0` is correct.
2. **Empty state width** (`data-table.tsx`): the empty row spans the visible
   leaf columns instead of all columns, so hidden columns no longer leave the
   message off-centre.
3. **Pagination overflow** (`data-table-pagination.tsx`): removed
   `overflow-auto`, which could introduce a nested scrollbar; `flex-wrap`
   already handles narrow widths.
4. **Localized columns** (`users-table/columns.tsx`,
   `product-tables/columns.tsx`): headers, view-option labels and filter
   placeholders now come from next-intl instead of hardcoded English.

## Validation

Run from the repository root with Bun:

| Check                                    | Result                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| `bun run typecheck`                      | Pass                                                                         |
| `bun run lint:strict`                    | Pass                                                                         |
| `bun run test`                           | 208 pass, 0 fail                                                             |
| `bun run design:check`                   | Pass                                                                         |
| `bun run skills:check`                   | Pass                                                                         |
| `bun run arch`                           | Pass                                                                         |
| `bun run build`                          | Pass                                                                         |
| `bun run test:e2e -- --project=chromium` | 23 passed, 1 skipped (performance), including authenticated DataTable states |

Manual browser verification with Playwright covered desktop, mobile, dark
mode, and a forced RTL table viewport. No visual baseline was approved or
updated.

## Update procedure

1. Pin a new upstream revision and inspect the Radix variant, not the Base UI
   variant.
2. Re-run this matrix against the new revision; do not assume file names or
   APIs are stable.
3. Keep local design tokens, next-intl strings, strict TypeScript generics, and
   architecture boundaries.
4. Record changed files, local modifications, and license obligations in
   `docs/PROVENANCE.md`.
5. Run the validation table above, including browser checks for responsive,
   dark, and RTL states.
