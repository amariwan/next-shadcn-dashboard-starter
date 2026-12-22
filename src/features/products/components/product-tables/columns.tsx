'use client';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import type { Product } from '../../api/types';
import type { AppColumn, AppColumnDef } from '@/types/data-table';
import { Icons } from '@/components/icons';
import Image from 'next/image';
import { CellAction } from './cell-action';
import { CATEGORY_OPTIONS } from './options';

type Translate = (key: string) => string;

export function getProductColumns(t: Translate): AppColumnDef<Product>[] {
  return [
    {
      accessorKey: 'photo_url',
      header: t('image'),
      size: 64,
      minSize: 64,
      maxSize: 72,
      meta: { label: t('image') },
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
        <DataTableColumnHeader column={column} title={t('name')} />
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
        label: t('name'),
        placeholder: t('searchPlaceholder'),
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
        <DataTableColumnHeader column={column} title={t('category')} />
      ),
      cell: ({ cell }) => {
        const category = cell.getValue<Product['category']>();

        return <span className='text-muted-foreground text-sm capitalize'>{category}</span>;
      },
      enableColumnFilter: true,
      meta: {
        label: t('category'),
        variant: 'multiSelect',
        options: CATEGORY_OPTIONS
      }
    },
    {
      accessorKey: 'price',
      header: t('price'),
      size: 120,
      minSize: 100,
      meta: { align: 'end', label: t('price') },
      cell: ({ cell }) => <span dir='ltr'>{cell.getValue<Product['price']>()}</span>
    },
    {
      accessorKey: 'description',
      header: t('descriptionLabel'),
      size: 360,
      minSize: 240,
      meta: { label: t('descriptionLabel') },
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
      meta: { align: 'center', label: t('actions') },
      cell: ({ row }) => <CellAction data={row.original} />
    }
  ];
}
