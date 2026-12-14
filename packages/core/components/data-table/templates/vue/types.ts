import type { VNodeChild } from "vue";
import type { RowKey, SortState } from "@defied/prism-core/components/data-table";

export type { RowKey, SortState };

/**
 * A row property name, or a function of the row. Property names keep the
 * columns plain data, so they can be serialized (e.g. passed from a server).
 */
export type DataTableAccessor<Row> = (keyof Row & string) | ((row: Row) => unknown);

export interface DataTableColumn<Row> {
  /** Unique column id; also the sort key. */
  id: string;
  header: VNodeChild;
  /** Cell value (a property name or a function); used for sorting and, without `cell`, for display. */
  accessor: DataTableAccessor<Row>;
  /** Custom cell content. A `#cell-<id>="{ row, value }"` slot works too. */
  cell?: (row: Row, value: unknown) => VNodeChild;
  sortable?: boolean;
  /** Ascending comparator on accessor values. */
  compare?: (a: unknown, b: unknown) => number;
  /** Render this column's cells as row headers (<th scope="row">). */
  rowHeader?: boolean;
}
