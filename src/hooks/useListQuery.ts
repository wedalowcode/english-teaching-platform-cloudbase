import { useEffect, useRef, useState } from "react";

import { toast } from "sonner";

export type ListQueryParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

export type ListQueryResult<T> = {
  items: T[];
  total: number;
};

export function useListQuery<T>(
  fetcher: (
    params: ListQueryParams
  ) => Promise<ListQueryResult<T>>,
  errorMessage = "列表加载失败"
) {
  // 输入框里正在编辑的条件
  const [keyword, setKeyword] = useState("");

  const [status, setStatus] = useState("all");

  // 已经提交、真正用于查询的条件
  const [applied, setApplied] = useState({
    keyword: "",
    status: "all",
  });

  const [page, setPage] = useState(1);

  const [pageSize, setPageSize] = useState(10);

  const [data, setData] = useState<T[]>([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  // 操作完成后通过改变这个值，通知列表重新加载
  const [refreshKey, setRefreshKey] = useState(0);

  // 始终使用最新的查询函数，又不让它成为 effect 的依赖
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        const result = await fetcherRef.current({
          keyword: applied.keyword,
          status: applied.status,
          page,
          pageSize,
        });

        // 条件已经变化，丢弃过期的结果
        if (cancelled) return;

        setData(result.items);

        setTotal(result.total);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : errorMessage
        );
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
  }, [applied, page, pageSize, refreshKey, errorMessage]);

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

    setStatus("all");

    setPage(1);

    setApplied({
      keyword: "",
      status: "all",
    });
  }

  // 切换每页条数，同样回到第一页
  function changePageSize(size: number) {
    setPageSize(size);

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
    page,
    setPage,
    pageSize,
    changePageSize,
    search,
    clear,
    refresh,
  };
}