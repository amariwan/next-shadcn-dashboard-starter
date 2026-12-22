'use client';
import { Badge } from '@/components/ui/badge';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import { StatusIndicator } from '@/components/ui/status-indicator';
import type { User } from '../../api/types';
import type { AppColumn, AppColumnDef } from '@/types/data-table';
import { Icons } from '@/components/icons';
import { CellAction } from './cell-action';
import { ROLE_OPTIONS } from './options';

type Translate = (key: string) => string;

export function getUserColumns(t: Translate): AppColumnDef<User>[] {
  return [
    {
      id: 'name',
      accessorFn: (row) => `${row.first_name} ${row.last_name}`,
      size: 360,
      minSize: 240,
      header: ({ column }: { column: AppColumn<User> }) => (
        <DataTableColumnHeader column={column} title={t('name')} />
      ),
      cell: ({ row }) => (
        <div className='flex min-w-0 flex-col'>
          <span
            className='truncate font-medium'
            title={`${row.original.first_name} ${row.original.last_name}`}
          >
            {row.original.first_name} {row.original.last_name}
          </span>
          <span className='text-muted-foreground truncate text-[13px]' title={row.original.email}>
            {row.original.email}
          </span>
        </div>
      ),
      meta: {
        label: t('name'),
        placeholder: t('searchPlaceholder'),
        grow: true,
        variant: 'text' as const,
        icon: Icons.text
      },
      enableColumnFilter: true
    },
    {
      accessorKey: 'phone',
      header: t('phone'),
      size: 180,
      minSize: 160,
      meta: { label: t('phone') },
      cell: ({ cell }) => <span dir='ltr'>{cell.getValue<User['phone']>()}</span>
    },
    {
      id: 'role',
      accessorKey: 'role',
      enableSorting: false,
      size: 160,
      minSize: 140,
      header: ({ column }: { column: AppColumn<User> }) => (
        <DataTableColumnHeader column={column} title={t('role')} />
      ),
      cell: ({ cell }) => {
        return (
          <Badge variant='secondary' className='font-normal capitalize'>
            {cell.getValue<User['role']>()}
          </Badge>
        );
      },
      enableColumnFilter: true,
      meta: {
        label: t('role'),
        variant: 'multiSelect' as const,
        options: ROLE_OPTIONS
      }
    },
    {
      accessorKey: 'status',
      header: t('status'),
      size: 150,
      minSize: 130,
      meta: { label: t('status') },
      cell: ({ cell }) => {
        const status = cell.getValue<User['status']>();
        const variant =
          status === 'Active' ? 'active' : status === 'Invited' ? 'pending' : 'inactive';
        return <StatusIndicator variant={variant}>{status}</StatusIndicator>;
      }
    },
    {
      id: 'actions',
      size: 48,
      minSize: 48,
      maxSize: 56,
      meta: { align: 'center', label: t('actions') },
      cell: ({ row }) => <CellAction data={row.original} />
    }
  ];
}
