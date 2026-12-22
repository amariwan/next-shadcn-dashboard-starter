'use client';

import type { RowData } from '@tanstack/react-table';
import type { AppColumn } from '@/types/data-table';
import { Icons } from '@/components/icons';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChevronDownIcon, ChevronUpIcon, CaretSortIcon, Cross2Icon } from '@radix-ui/react-icons';
import { useTranslations } from 'next-intl';

interface DataTableColumnHeaderProps<TData extends RowData, TValue> {
  column: AppColumn<TData, TValue>;
  title: string;
  className?: string;
}

export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  title,
  className
}: DataTableColumnHeaderProps<TData, TValue>) {
  const t = useTranslations('table');

  if (!column.getCanSort() && !column.getCanHide()) {
    return <div className={cn(className)}>{title}</div>;
  }

  const sorted = column.getIsSorted();
  const sortIndex = column.getSortIndex();
  const sortingCount = column.table.store.state.sorting.length;

  function onSortDirectionChange(direction: 'asc' | 'desc') {
    if (sorted === direction) {
      column.clearSorting();
      return;
    }

    column.table.setSorting((prev) => {
      const next = { id: column.id, desc: direction === 'desc' };
      if (!column.getCanMultiSort()) return [next];

      return [next, ...prev.filter((item) => item.id !== column.id)].slice(
        0,
        column.table.options.maxMultiSortColCount ?? Number.POSITIVE_INFINITY
      );
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='sm'
          aria-label={t('sortAndHideOptions', { column: title })}
          className={cn(
            'text-foreground -ms-2 h-8 gap-1.5 px-2 text-[13px] font-medium',
            className
          )}
        >
          {title}
          {sorted && sortingCount > 1 && (
            <span className='bg-muted text-muted-foreground rounded-sm px-1 text-[10px] leading-4 tabular-nums'>
              {sortIndex + 1}
            </span>
          )}
          {column.getCanSort() &&
            (sorted === 'desc' ? (
              <ChevronDownIcon className='text-foreground' />
            ) : sorted === 'asc' ? (
              <ChevronUpIcon className='text-foreground' />
            ) : (
              <CaretSortIcon className='text-muted-foreground/70' />
            ))}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-44'>
        {column.getCanSort() && (
          <>
            <DropdownMenuCheckboxItem
              checked={sorted === 'asc'}
              onClick={() => onSortDirectionChange('asc')}
            >
              <ChevronUpIcon />
              {column.getCanMultiSort() && sorted ? t('addAscending') : t('ascending')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={sorted === 'desc'}
              onClick={() => onSortDirectionChange('desc')}
            >
              <ChevronDownIcon />
              {column.getCanMultiSort() && sorted ? t('addDescending') : t('descending')}
            </DropdownMenuCheckboxItem>
            {sorted && (
              <DropdownMenuItem onClick={() => column.clearSorting()}>
                <Cross2Icon />
                {t('clearSort')}
              </DropdownMenuItem>
            )}
          </>
        )}
        {column.getCanSort() && column.getCanHide() && <DropdownMenuSeparator />}
        {column.getCanHide() && (
          <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
            <Icons.eyeOff />
            {t('hideColumn')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
