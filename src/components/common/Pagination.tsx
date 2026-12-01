import type { SyntheticEvent } from "react";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const pageSizeOptions = [
  { value: "10", label: "10 条" },
  { value: "20", label: "20 条" },
  { value: "50", label: "50 条" },
  { value: "100", label: "100 条" },
];

type PaginationProps = {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

export default function Pagination({
  page,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const pageCount = Math.max(
    1,
    Math.ceil(total / pageSize)
  );

  function goToPage(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;

    const targetPage = Number(
      new FormData(form).get("page")
    );

    const nextPage = Number.isInteger(targetPage)
      ? Math.min(Math.max(targetPage, 1), pageCount)
      : page;

    // 页码没有变化时，把输入框恢复成当前页码
    if (nextPage === page) {
      form.reset();
      return;
    }

    onPageChange(nextPage);
  }

  return (
    <div className="flex flex-col gap-4 border-t p-4 md:flex-row md:items-center md:justify-between">
      <div className="text-sm text-muted-foreground">
        共 {total} 条记录，第 {page} / {pageCount} 页
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap text-sm text-muted-foreground">
            每页
          </span>

          <Select
            value={String(pageSize)}
            items={pageSizeOptions}
            onValueChange={(value) => {
              if (value) {
                onPageSizeChange(Number(value));
              }
            }}
          >
            <SelectTrigger className="w-20">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {pageSizeOptions.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
        >
          首页
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </Button>

        <form
          key={page}
          className="flex items-center gap-2"
          onSubmit={goToPage}
        >
          <Input
            name="page"
            type="number"
            min={1}
            max={pageCount}
            className="w-16"
            defaultValue={page}
          />

          <Button
            type="submit"
            variant="outline"
            size="sm"
          >
            跳转
          </Button>
        </form>

        <Button
          variant="outline"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(pageCount)}
        >
          尾页
        </Button>
      </div>
    </div>
  );
}