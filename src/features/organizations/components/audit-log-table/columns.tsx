'use client';

import { Badge } from '@/components/ui/badge';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import type { AuditLogItem } from '../../api/types';
import type { AppColumn, AppColumnDef } from '@/types/data-table';
import { Icons } from '@/components/icons';
import { formatDate } from '@/lib/format';

function getActionBadgeClass(action: string): string {
  if (action.includes('delete') || action.includes('revoke') || action.includes('remove')) {
    return 'border-destructive/30 bg-destructive/5 text-destructive';
  }
  if (action.includes('create') || action.includes('join')) {
    return 'border-foreground/20 bg-foreground/5 text-foreground';
  }
  if (action.includes('rename') || action.includes('role') || action.includes('update')) {
    return 'border-border bg-muted/40 text-muted-foreground';
  }
  return 'border-border text-muted-foreground';
}

export const columns: AppColumnDef<AuditLogItem>[] = [
  {
    id: 'createdAt',
    accessorKey: 'createdAt',
    size: 180,
    minSize: 160,
    header: ({ column }: { column: AppColumn<AuditLogItem> }) => (
      <DataTableColumnHeader column={column} title='Date & Time' />
    ),
    cell: ({ row }) => {
      const dateStr = row.original.createdAt;
      const formatted = formatDate(dateStr, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      const time = new Date(dateStr).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      return (
        <div className='flex flex-col text-xs'>
          <span className='font-medium text-foreground'>{formatted}</span>
          <span className='font-mono text-muted-foreground'>{time}</span>
        </div>
      );
    },
    enableSorting: false
  },
  {
    id: 'user',
    accessorKey: 'userName',
    size: 220,
    minSize: 180,
    header: 'User',
    meta: { grow: true },
    cell: ({ row }) => {
      const name = row.original.userName;
      const email = row.original.userEmail;
      const userId = row.original.userId;

      return (
        <div className='flex min-w-0 flex-col text-[13px]'>
          <span
            className='text-foreground truncate font-medium'
            title={name || 'System / Anonymous'}
          >
            {name || 'System / Anonymous'}
          </span>
          <span className='text-muted-foreground truncate' title={email || userId}>
            {email || userId}
          </span>
        </div>
      );
    },
    enableSorting: false
  },
  {
    id: 'action',
    accessorKey: 'action',
    size: 160,
    minSize: 140,
    header: ({ column }: { column: AppColumn<AuditLogItem> }) => (
      <DataTableColumnHeader column={column} title='Action' />
    ),
    cell: ({ row }) => {
      const action = row.original.action;

      return (
        <Badge
          variant='outline'
          className={`font-mono text-[11px] font-normal capitalize ${getActionBadgeClass(action)}`}
        >
          {action}
        </Badge>
      );
    },
    meta: {
      label: 'Action',
      placeholder: 'Search action...',
      variant: 'text',
      icon: Icons.clock
    },
    enableColumnFilter: true,
    enableSorting: false
  },
  {
    id: 'entity',
    accessorKey: 'entityType',
    size: 220,
    minSize: 180,
    header: 'Entity',
    cell: ({ row }) => {
      const type = row.original.entityType;
      const id = row.original.entityId;

      return (
        <div className='flex items-center gap-1.5 text-xs'>
          <span className='text-muted-foreground text-[11px] font-medium tracking-wide uppercase'>
            {type}
          </span>
          <span className='text-muted-foreground max-w-[120px] truncate font-mono' title={id}>
            {id}
          </span>
        </div>
      );
    },
    enableSorting: false
  },
  {
    id: 'organization',
    accessorKey: 'organizationName',
    size: 180,
    minSize: 150,
    header: 'Workspace',
    cell: ({ row }) => {
      const orgName = row.original.organizationName;

      return (
        <div className='flex items-center gap-1 text-xs text-muted-foreground'>
          <Icons.building className='h-3.5 w-3.5 shrink-0' />
          <span className='truncate max-w-[140px]'>{orgName || 'Global'}</span>
        </div>
      );
    },
    enableSorting: false
  },
  {
    id: 'metadata',
    header: 'Metadata',
    size: 240,
    minSize: 180,
    cell: ({ row }) => {
      const metadata = row.original.metadata;
      if (!metadata || Object.keys(metadata).length === 0) {
        return <span className='text-xs text-muted-foreground'>—</span>;
      }

      return (
        <code
          className='text-[11px] bg-muted/60 px-1.5 py-0.5 rounded font-mono text-muted-foreground max-w-[200px] truncate block'
          title={JSON.stringify(metadata, null, 2)}
        >
          {JSON.stringify(metadata)}
        </code>
      );
    },
    enableSorting: false
  }
];
