import { useEffect, useRef, useState } from "react";

import { toast } from "sonner";

export type ListSort = {
  column: string;
  ascending: boolean;
};

export type ListQueryParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
  // 排序：暂未在页面使用，作为后续列表的扩展点
  sort: ListSort | null;
  // 多条件筛选：后续学员、课程等列表可以按需传入
  filters: Record<string, string>;
};

export type ListQueryResult<T> = {
  items: T[];
  total: number;
};

export type ListQueryOptions<TStatus extends string = string> = {
  errorMessage?: string;
  initialStatus?: TStatus;
  initialPageSize?: number;
  // 关键词输入后自动查询的防抖时间
  debounceMs?: number;
};

export function useListQuery<
  T,
  TStatus extends string = string,
>(
  fetcher: (
    params: ListQueryParams & { status: TStatus }
  ) => Promise<ListQueryResult<T>>,
  options: ListQueryOptions<TStatus> | string = {}
) {
  const config =
    typeof options === "string"
      ? { errorMessage: options }
      : options;

  const errorMessage = config.errorMessage ?? "列表加载失败";

  const debounceMs = config.debounceMs ?? 400;

  // 输入框里正在编辑的条件
  const [keyword, setKeyword] = useState("");

  const [status, setStatusState] = useState<TStatus>(
    config.initialStatus ?? ("all" as TStatus)
  );

  // 已经提交、真正用于查询的条件
  const [applied, setApplied] = useState({
    keyword: "",
    status: config.initialStatus ?? ("all" as TStatus),
  });

  const [sort, setSortState] = useState<ListSort | null>(null);

  const [filters, setFiltersState] = useState<
    Record<string, string>
  >({});

  const [page, setPage] = useState(1);

  const [pageSize, setPageSize] = useState(
    config.initialPageSize ?? 10
  );

  const [data, setData] = useState<T[]>([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  // 查询失败时供页面展示空态和重试
  const [error, setError] = useState<string | null>(null);

  // 操作完成后通过改变这个值，通知列表重新加载
  const [refreshKey, setRefreshKey] = useState(0);

  // 始终使用最新的查询函数，又不让它成为 effect 的依赖
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // 关键词输入后自动提交，避免每次都要点查询
  useEffect(() => {
    const timer = setTimeout(() => {
      const nextKeyword = keyword.trim();

      setApplied((previous) =>
        previous.keyword === nextKeyword
          ? previous
          : { ...previous, keyword: nextKeyword }
      );

      setPage(1);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [keyword, debounceMs]);

  // 切换状态筛选：立即生效，并回到第一页
  function setStatus(next: TStatus) {
    setStatusState(next);

    setPage(1);

    setApplied((previous) => ({
      ...previous,
      status: next,
    }));
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await fetcherRef.current({
          keyword: applied.keyword,
          status: applied.status,
          page,
          pageSize,
          sort,
          filters,
        });

        // 条件已经变化，丢弃过期的结果
        if (cancelled) return;

        setData(result.items);

        setTotal(result.total);
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error ? err.message : errorMessage;

        setError(message);

        toast.error(message);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    applied,
    page,
    pageSize,
    sort,
    filters,
    refreshKey,
    errorMessage,
  ]);

  // 点击查询：提交条件，并回到第一页
  function search() {
    setPage(1);

    setApplied({
      keyword: keyword.trim(),
      status,
    });
  }

  // 清空条件
  function clear() {
    setKeyword("");

    setStatusState(config.initialStatus ?? ("all" as TStatus));

    setSortState(null);

    setFiltersState({});

    setPage(1);

    setApplied({
      keyword: "",
      status: config.initialStatus ?? ("all" as TStatus),
    });
  }

  // 切换每页条数，同样回到第一页
  function changePageSize(size: number) {
    setPageSize(size);

    setPage(1);
  }

  // 切换排序，回到第一页
  function changeSort(next: ListSort | null) {
    setSortState(next);

    setPage(1);
  }

  // 更新多条件筛选，回到第一页
  function updateFilters(next: Record<string, string>) {
    setFiltersState(next);

    setPage(1);
  }

  // 重新加载当前页
  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  return {
    keyword,
    setKeyword,
    status,
    setStatus,
    data,
    total,
    loading,
    error,
    sort,
    changeSort,
    filters,
    setFilters: updateFilters,
    page,
    setPage,
    pageSize,
    changePageSize,
    search,
    clear,
    refresh,
  };
}
