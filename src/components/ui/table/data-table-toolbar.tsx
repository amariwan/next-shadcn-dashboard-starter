'use client';

import type { RowData } from '@tanstack/react-table';
import type { AppColumn, AppTable } from '@/types/data-table';
import * as React from 'react';

import { DataTableDateFilter } from '@/components/ui/table/data-table-date-filter';
import { DataTableFacetedFilter } from '@/components/ui/table/data-table-faceted-filter';
import { DataTableSliderFilter } from '@/components/ui/table/data-table-slider-filter';
import { DataTableViewOptions } from '@/components/ui/table/data-table-view-options';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Cross2Icon } from '@radix-ui/react-icons';
import { useTranslations } from 'next-intl';

interface DataTableToolbarProps<TData extends RowData> extends React.ComponentProps<'div'> {
  table: AppTable<TData>;
}

export function DataTableToolbar<TData extends RowData>({
  table,
  children,
  className,
  ...props
}: DataTableToolbarProps<TData>) {
  const tCommon = useTranslations('common');
  const isFiltered = table.state.columnFilters.length > 0;

  const columns = React.useMemo(
    () => table.getAllColumns().filter((column) => column.getCanFilter()),
    [table]
  );

  const onReset = React.useCallback(() => {
    table.resetColumnFilters();
  }, [table]);

  return (
    <div
      data-slot='data-table-toolbar'
      role='toolbar'
      aria-orientation='horizontal'
      className={cn('flex w-full flex-wrap items-center justify-between gap-3 py-0.5', className)}
      {...props}
    >
      <div className='flex flex-1 flex-wrap items-center gap-2'>
        {columns.map((column) => (
          <DataTableToolbarFilter key={column.id} column={column} />
        ))}
        {isFiltered && (
          <Button
            aria-label={tCommon('actions.reset')}
            variant='ghost'
            size='sm'
            className='text-muted-foreground hover:text-foreground h-8 border border-dashed'
            onClick={onReset}
          >
            <Cross2Icon />
            {tCommon('actions.reset')}
          </Button>
        )}
      </div>
      <div className='flex items-center gap-2'>
        {children}
        <DataTableViewOptions table={table} />
      </div>
    </div>
  );
}
interface DataTableToolbarFilterProps<TData extends RowData> {
  column: AppColumn<TData>;
}

function DataTableToolbarFilter<TData extends RowData>({
  column
}: DataTableToolbarFilterProps<TData>) {
  {
    const columnMeta = column.columnDef.meta;

    const onFilterRender = React.useCallback(() => {
      if (!columnMeta?.variant) return null;

      switch (columnMeta.variant) {
        case 'text':
          return (
            <div key={column.id} className='relative'>
              <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 start-2 size-3.5 -translate-y-1/2' />
              <Input
                aria-label={columnMeta.label ?? column.id}
                placeholder={columnMeta.placeholder ?? columnMeta.label}
                value={(column.getFilterValue() as string) ?? ''}
                onChange={(event) => column.setFilterValue(event.target.value)}
                className='h-8 w-40 ps-7 lg:w-56'
              />
            </div>
          );

        case 'number':
          return (
            <div key={column.id} className='relative'>
              <Input
                aria-label={columnMeta.label ?? column.id}
                type='number'
                inputMode='numeric'
                placeholder={columnMeta.placeholder ?? columnMeta.label}
                value={(column.getFilterValue() as string) ?? ''}
                onChange={(event) => column.setFilterValue(event.target.value)}
                className={cn('h-8 w-[120px]', columnMeta.unit && 'pe-8')}
              />
              {columnMeta.unit && (
                <span className='bg-accent text-muted-foreground absolute top-0 end-0 bottom-0 flex items-center rounded-e-md px-2 text-sm'>
                  {columnMeta.unit}
                </span>
              )}
            </div>
          );

        case 'range':
          return <DataTableSliderFilter column={column} title={columnMeta.label ?? column.id} />;

        case 'date':
        case 'dateRange':
          return (
            <DataTableDateFilter
              column={column}
              title={columnMeta.label ?? column.id}
              multiple={columnMeta.variant === 'dateRange'}
            />
          );

        case 'select':
        case 'multiSelect':
          return (
            <DataTableFacetedFilter
              column={column}
              title={columnMeta.label ?? column.id}
              options={columnMeta.options ?? []}
              multiple={columnMeta.variant === 'multiSelect'}
            />
          );

        // Boolean columns are filtered through the filter builder; the toolbar
        // intentionally renders no inline control for them.
        case 'boolean':
          return null;

        default:
          return null;
      }
    }, [column, columnMeta]);

    return onFilterRender();
  }
}
