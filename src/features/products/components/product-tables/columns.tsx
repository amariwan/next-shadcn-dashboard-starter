'use client';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import type { Product } from '../../api/types';
import type { AppColumn, AppColumnDef } from '@/types/data-table';
import { Icons } from '@/components/icons';
import Image from 'next/image';
import { CellAction } from './cell-action';
import { CATEGORY_OPTIONS } from './options';

export const columns: AppColumnDef<Product>[] = [
  {
    accessorKey: 'photo_url',
    header: 'Image',
    size: 64,
    minSize: 64,
    maxSize: 72,
    cell: ({ row }) => {
      return (
        <div className='bg-muted relative size-10 overflow-hidden rounded-md'>
          <Image
            src={row.getValue('photo_url')}
            alt={row.getValue('name')}
            fill
            sizes='40px'
            className='object-cover'
          />
        </div>
      );
    }
  },
  {
    id: 'name',
    accessorKey: 'name',
    size: 280,
    minSize: 200,
    header: ({ column }: { column: AppColumn<Product> }) => (
      <DataTableColumnHeader column={column} title='Name' />
    ),
    cell: ({ cell }) => {
      const name = cell.getValue<Product['name']>();
      return (
        <span className='block truncate' title={name}>
          {name}
        </span>
      );
    },
    meta: {
      label: 'Name',
      placeholder: 'Search products...',
      grow: true,
      variant: 'text',
      icon: Icons.text
    },
    enableColumnFilter: true
  },
  {
    id: 'category',
    accessorKey: 'category',
    enableSorting: false,
    size: 170,
    minSize: 150,
    header: ({ column }: { column: AppColumn<Product> }) => (
      <DataTableColumnHeader column={column} title='Category' />
    ),
    cell: ({ cell }) => {
      const category = cell.getValue<Product['category']>();

      return <span className='text-muted-foreground text-sm capitalize'>{category}</span>;
    },
    enableColumnFilter: true,
    meta: {
      label: 'Category',
      variant: 'multiSelect',
      options: CATEGORY_OPTIONS
    }
  },
  {
    accessorKey: 'price',
    header: 'Price',
    size: 120,
    minSize: 100,
    meta: { align: 'end' },
    cell: ({ cell }) => <span dir='ltr'>{cell.getValue<Product['price']>()}</span>
  },
  {
    accessorKey: 'description',
    header: 'Description',
    size: 360,
    minSize: 240,
    cell: ({ cell }) => {
      const description = cell.getValue<Product['description']>();
      return (
        <span className='text-muted-foreground block truncate' title={description}>
          {description}
        </span>
      );
    }
  },

  {
    id: 'actions',
    size: 48,
    minSize: 48,
    maxSize: 56,
    meta: { align: 'center' },
    cell: ({ row }) => <CellAction data={row.original} />
  }
];
