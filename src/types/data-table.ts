import type { DataTableConfig } from '@/config/data-table';
import type { AppTableFeatures } from '@/lib/table-features';
import type {
  CellData,
  Column,
  ColumnDef,
  ColumnSort,
  ReactTable,
  Row,
  RowData,
  TableFeatures
} from '@tanstack/react-table';

declare module '@tanstack/react-table' {
  // biome-ignore lint/correctness/noUnusedVariables: Interface type parameters required by @tanstack/react-table
  interface ColumnMeta<
    TFeatures extends TableFeatures,
    TData extends RowData,
    TValue extends CellData = CellData
  > {
    label?: string;
    placeholder?: string;
    variant?: FilterVariant;
    align?: 'start' | 'center' | 'end';
    /** Lets this column absorb leftover width in a fixed-layout table. */
    grow?: boolean;
    options?: Option[];
    range?: [number, number];
    unit?: string;
    icon?: React.ComponentType<{ className?: string }>;
  }
}

export type AppTable<TData extends RowData> = ReactTable<AppTableFeatures, TData>;

export type AppColumn<TData extends RowData, TValue = unknown> = Column<
  AppTableFeatures,
  TData,
  TValue
>;

export type AppColumnDef<TData extends RowData, TValue = unknown> = ColumnDef<
  AppTableFeatures,
  TData,
  TValue
>;

export type AppRow<TData extends RowData> = Row<AppTableFeatures, TData>;

export interface Option {
  label: string;
  value: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

export type FilterOperator = DataTableConfig['operators'][number];
export type FilterVariant = DataTableConfig['filterVariants'][number];
export type JoinOperator = DataTableConfig['joinOperators'][number];

export interface ExtendedColumnSort<TData> extends Omit<ColumnSort, 'id'> {
  id: Extract<keyof TData, string>;
}

export interface FilterItemSchema {
  id: string;
  value: string | string[];
  variant: FilterVariant;
  operator: FilterOperator;
  filterId: string;
}

export interface ExtendedColumnFilter<TData> extends FilterItemSchema {
  id: Extract<keyof TData, string>;
}

export interface DataTableRowAction<TData extends RowData> {
  row: AppRow<TData>;
  variant: 'update' | 'delete';
}
