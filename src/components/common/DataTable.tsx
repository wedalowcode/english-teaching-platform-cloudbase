import type { ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import Pagination from "@/components/common/Pagination";

export type DataTableColumn<T> = {
  key: keyof T;
  title: string;
  width?: string;
  render?: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  actions?: (row: T) => ReactNode;
  emptyText?: string;
};

export default function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  actions,
  emptyText = "暂无数据",
}: DataTableProps<T>) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="w-full overflow-x-auto">
        <Table className="min-w-max">
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead
                  key={String(column.key)}
                  style={{
                    width: column.width,
                  }}
                  className="whitespace-nowrap"
                >
                  {column.title}
                </TableHead>
              ))}

              {actions && (
                <TableHead className="sticky right-0 z-20 w-32 bg-background text-center shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.3)]">
                  操作
                </TableHead>
              )}
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (actions ? 1 : 0)}
                  className="h-24 text-center text-muted-foreground"
                >
                  正在加载...
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (actions ? 1 : 0)}
                  className="h-24 text-center text-muted-foreground"
                >
                  {emptyText}
                </TableCell>
              </TableRow>
            ) : (
              data.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((column) => (
                    <TableCell
                      key={String(column.key)}
                      className="whitespace-nowrap"
                    >
                      {column.render
                        ? column.render(row)
                        : String(row[column.key] ?? "-")}
                    </TableCell>
                  ))}

                  {actions && (
                    <TableCell className="sticky right-0 z-10 bg-background text-center shadow-[-4px_0_8px_-6px_rgba(0,0,0,0.3)]">
                      {actions(row)}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination
        page={page}
        total={total}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}