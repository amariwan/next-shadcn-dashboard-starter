import { flexRender } from '@tanstack/react-table';
import * as React from 'react';

import { DataTablePagination } from '@/components/ui/table/data-table-pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader
} from '@/components/ui/table';
import { getCommonPinningStyles } from '@/lib/data-table';
import { cn } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { getLocaleDirection } from '@/i18n/routing';
import { useLocale, useTranslations } from 'next-intl';
import type { AppTable } from '@/types/data-table';
import type { RowData } from '@tanstack/react-table';

interface DataTableProps<TData extends RowData> extends React.ComponentProps<'div'> {
  table: AppTable<TData>;
  actionBar?: React.ReactNode;
  /**
   * Optional bounded scrolling mode. By default the table is content-sized and
   * the page scrolls; pass a CSS max-height to keep the header sticky inside a
   * dedicated scroll region.
   *
   * The header is only made sticky inside that bounded region. A page-level
   * sticky header cannot work here: the horizontal scroll container needed for
   * narrow viewports is also the sticky containing block, so a page offset
   * would push the header over the first rows instead of keeping it visible.
   */
  maxHeight?: number | string;
}

export function DataTable<TData extends RowData>({
  table,
  actionBar,
  maxHeight,
  children
}: DataTableProps<TData>) {
  const t = useTranslations('common');
  const dir = getLocaleDirection(useLocale());
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = React.useState(false);
  const hasVisibleSelectedRows = table.getRowModel().rows.some((row) => row.getIsSelected());

  React.useEffect(() => {
    const element = scrollRef.current;
    if (!element) return () => {};

    const checkOverflow = () => {
      const tableElement = element.querySelector('table');
      const tableWidth = tableElement?.getBoundingClientRect().width ?? 0;
      setHasHorizontalOverflow(tableWidth > element.clientWidth + 1);
    };

    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(element);
    const tableElement = element.querySelector('table');
    if (tableElement) observer.observe(tableElement);
    window.addEventListener('resize', checkOverflow);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', checkOverflow);
    };
  }, []);

  function onTableKeyDown(event: React.KeyboardEvent<HTMLTableElement>) {
    if (event.key !== 'Escape' || event.nativeEvent.defaultPrevented) return;

    const selectedRowIds = table
      .getRowModel()
      .rows.filter((row) => row.getIsSelected())
      .map((row) => row.id);
    if (selectedRowIds.length === 0) return;

    event.preventDefault();
    table.setRowSelection((prev) => {
      const next = { ...prev };
      for (const rowId of selectedRowIds) delete next[rowId];
      return next;
    });
    return;
  }

  return (
    <div dir={dir} data-slot='data-table' className='flex w-full min-w-0 flex-col gap-3'>
      {children}
      <div className='min-w-0 overflow-clip rounded-xl border bg-card'>
        <div
          ref={scrollRef}
          data-slot='table-scroll'
          className={cn(
            'w-full min-w-0',
            maxHeight
              ? 'overflow-auto overscroll-contain'
              : hasHorizontalOverflow
                ? 'overflow-x-auto'
                : 'overflow-visible'
          )}
          style={maxHeight ? { maxHeight } : undefined}
        >
          <Table
            onKeyDown={onTableKeyDown}
            containerClassName='overflow-visible'
            className='table-fixed'
            style={{ minWidth: table.getTotalSize() }}
          >
            <TableHeader className={cn(maxHeight && 'sticky top-0 z-10')}>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className='hover:bg-transparent'>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const pinned = header.column.getIsPinned();

                    return (
                      <TableHead
                        key={header.id}
                        scope='col'
                        colSpan={header.colSpan}
                        className={cn(
                          header.column.columnDef.meta?.align === 'end' && 'text-end',
                          header.column.columnDef.meta?.align === 'center' && 'text-center',
                          pinned && 'bg-card'
                        )}
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : undefined
                        }
                        style={{
                          ...getCommonPinningStyles({
                            column: header.column,
                            showBoundary: hasHorizontalOverflow
                          }),
                          ...(header.column.columnDef.meta?.align === 'center'
                            ? { paddingInline: '0.25rem' }
                            : {})
                        }}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => {
                  const cells = row.getVisibleCells();
                  const rowHeaderId = (cells.find((cell) => cell.column.accessorFn) ?? cells[0])
                    ?.id;

                  return (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() ? 'selected' : undefined}
                      className='group/row'
                    >
                      {cells.map((cell) => {
                        const pinned = cell.column.getIsPinned();
                        const cellClassName = cn(
                          cell.column.columnDef.meta?.align === 'end' && 'text-end',
                          cell.column.columnDef.meta?.align === 'center' && 'text-center',
                          pinned &&
                            'bg-card group-hover/row:bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))] group-data-[state=selected]/row:bg-[color-mix(in_oklab,var(--primary)_5%,var(--card))]'
                        );
                        const cellStyle = {
                          ...getCommonPinningStyles({
                            column: cell.column,
                            showBoundary: hasHorizontalOverflow
                          }),
                          ...(cell.column.columnDef.meta?.align === 'center'
                            ? { paddingInline: '0.25rem' }
                            : {})
                        };
                        const content = flexRender(cell.column.columnDef.cell, cell.getContext());

                        if (cell.id === rowHeaderId) {
                          return (
                            <TableRowHeader
                              key={cell.id}
                              className={cellClassName}
                              style={cellStyle}
                            >
                              {content}
                            </TableRowHeader>
                          );
                        }

                        return (
                          <TableCell key={cell.id} className={cellClassName} style={cellStyle}>
                            {content}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })
              ) : (
                <TableRow className='hover:bg-transparent'>
                  <TableCell
                    colSpan={table.getVisibleLeafColumns().length}
                    className='h-56 text-center'
                  >
                    <div className='flex flex-col items-center justify-center gap-3'>
                      <div className='bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full'>
                        <Icons.search className='size-4' />
                      </div>
                      <p className='text-foreground text-sm font-medium'>
                        {t('empty.noResultsFound')}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      <div className='flex flex-col gap-2.5'>
        <DataTablePagination table={table} />
        {actionBar && hasVisibleSelectedRows && (
          <div
            data-slot='table-action-bar'
            className='flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2'
          >
            {actionBar}
          </div>
        )}
      </div>
    </div>
  );
}
