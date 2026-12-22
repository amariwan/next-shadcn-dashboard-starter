import type { AppTable } from '@/types/data-table';
import type { RowData } from '@tanstack/react-table';
import { Icons } from '@/components/icons';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { ChevronLeftIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { useTranslations } from 'next-intl';

interface DataTablePaginationProps<TData extends RowData> extends React.ComponentProps<'div'> {
  table: AppTable<TData>;
  pageSizeOptions?: number[];
}

export function DataTablePagination<TData extends RowData>({
  table,
  pageSizeOptions = [10, 20, 30, 40, 50],
  className,
  ...props
}: DataTablePaginationProps<TData>) {
  const t = useTranslations('common');
  const tTable = useTranslations('table');
  const { pageIndex, pageSize } = table.state.pagination;
  const currentPage = pageIndex + 1;
  const totalPages = Math.max(1, table.getPageCount());
  const pageRowCount = table.getRowModel().rows.length;
  const totalRowCount = table.options.rowCount;
  const rangeStart = pageIndex * pageSize + 1;
  const rangeEnd = rangeStart + pageRowCount - 1;
  const hasResultRange = totalRowCount !== undefined && pageRowCount > 0;
  const sizeOptions = pageSizeOptions.includes(pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pageSize].toSorted((a, b) => a - b);

  return (
    <div
      data-slot='data-table-pagination'
      className={cn(
        'flex w-full flex-wrap items-center justify-between gap-3 overflow-auto py-1',
        className
      )}
      {...props}
    >
      <div className='text-muted-foreground flex items-center gap-2 text-sm'>
        <span className='text-foreground font-medium'>
          {hasResultRange && totalRowCount !== undefined
            ? t('pagination.showingOf', {
                start: rangeStart,
                end: rangeEnd,
                total: totalRowCount
              })
            : t('pagination.pageOf', { current: currentPage, total: totalPages })}
        </span>
      </div>
      <div className='flex flex-wrap items-center gap-3 sm:gap-5'>
        <div className='hidden items-center gap-2 sm:flex'>
          <p className='text-muted-foreground text-sm whitespace-nowrap'>
            {t('pagination.rowsPerPage')}
          </p>
          <Select
            value={`${table.state.pagination.pageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger
              aria-label={t('pagination.rowsPerPage')}
              className='h-8 w-[4.5rem] [&[data-size]]:h-8'
            >
              <SelectValue placeholder={table.state.pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side='top'>
              {sizeOptions.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex items-center divide-x overflow-hidden rounded-md border bg-background shadow-xs'>
          <Button
            aria-label={tTable('firstPage')}
            variant='ghost'
            size='icon'
            className='size-8 rounded-none'
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <Icons.chevronsLeft className='rtl:rotate-180' />
          </Button>
          <Button
            aria-label={tTable('previousPage')}
            variant='ghost'
            size='icon'
            className='size-8 rounded-none'
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeftIcon className='rtl:rotate-180' />
          </Button>
          <Button
            aria-label={tTable('nextPage')}
            variant='ghost'
            size='icon'
            className='size-8 rounded-none'
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRightIcon className='rtl:rotate-180' />
          </Button>
          <Button
            aria-label={tTable('lastPage')}
            variant='ghost'
            size='icon'
            className='size-8 rounded-none'
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <Icons.chevronsRight className='rtl:rotate-180' />
          </Button>
        </div>
      </div>
    </div>
  );
}
