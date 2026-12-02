import { useEffect, useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import DataTable, { type DataTableColumn } from "@/components/common/DataTable";

import { getUserList } from "@/modules/users/service";

import type { UserListItem } from "@/modules/users/types";

import {
  BUSINESS_USER_STATUS,
  type BusinessUserStatus,
} from "@/lib/business-user";
import { useNavigate } from "react-router";

import { Pencil, Plus } from "lucide-react";

const statusLabels: Record<BusinessUserStatus, string> = {
  pending: "待开通",
  active: "正常",
  disabled: "已禁用",
};

const statusOptions = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: statusLabels.pending },
  { value: "active", label: statusLabels.active },
  { value: "disabled", label: statusLabels.disabled },
];

const columns: DataTableColumn<UserListItem>[] = [
  {
    key: "name",
    title: "姓名",
    width: "120px",
  },
  {
    key: "email",
    title: "邮箱",
    width: "220px",
  },
  {
    key: "phone",
    title: "手机号",
    width: "140px",
  },
  {
    key: "status",
    title: "状态",
    width: "100px",
    render: (row) => (
      <Badge
        variant={
          row.status === BUSINESS_USER_STATUS.ACTIVE
            ? "default"
            : row.status === BUSINESS_USER_STATUS.DISABLED
              ? "destructive"
              : "secondary"
        }
      >
        {statusLabels[row.status]}
      </Badge>
    ),
  },
  {
    key: "created_at",
    title: "创建时间",
    width: "180px",
    render: (row) => new Date(row.created_at).toLocaleString(),
  },
];
export default function UserListPage() {
  const navigate = useNavigate();

  const [keyword, setKeyword] = useState("");

  const [status, setStatus] = useState("all");

  const [searchKeyword, setSearchKeyword] = useState("");

  const [searchStatus, setSearchStatus] = useState("all");

  const [data, setData] = useState<UserListItem[]>([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadUsers() {
      setLoading(true);

      try {
        const result = await getUserList({
          keyword: searchKeyword,
          status: searchStatus,
          page,
          pageSize,
        });

        if (cancelled) return;

        setData(result.items);
        setTotal(result.total);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error ? error.message : "用户列表加载失败",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadUsers();

    return () => {
      cancelled = true;
    };
  }, [searchKeyword, searchStatus, page, pageSize]);

  function handleSearch() {
    setPage(1);
    setSearchKeyword(keyword.trim());
    setSearchStatus(status);
  }

  function handleReset() {
    setKeyword("");
    setStatus("all");
    setPage(1);
    setSearchKeyword("");
    setSearchStatus("all");
  }

  function handleCopyEmail(email: string) {
    void navigator.clipboard.writeText(email).then(
      () => toast.success("邮箱已复制"),
      () => toast.error("复制失败，请检查浏览器权限"),
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">用户管理</h2>

        <p className="text-sm text-muted-foreground">
          管理平台业务用户和账号状态
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
        <Input
          placeholder="搜索姓名、邮箱或手机号"
          className="w-full md:w-72"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              handleSearch();
            }
          }}
        />

        <Select
          value={status}
          items={statusOptions}
          onValueChange={(value) => setStatus(value ?? "all")}
        >
          <SelectTrigger className="w-36">
            <SelectValue placeholder="用户状态" />
          </SelectTrigger>

          <SelectContent>
            {statusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button onClick={handleSearch}>查询</Button>

        <Button variant="outline" onClick={handleReset}>
          重置
        </Button>
      </div>
      {/* 全局操作区域 */}
      <div className="flex justify-end">
        <Button onClick={() => navigate("/admin/users/new")}>
          <Plus />
          新增用户
        </Button>
      </div>
      <DataTable
        columns={columns}
        data={data}
        rowKey={(row) => row.id}
        loading={loading}
        total={total}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        actions={(row) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/admin/users/${row.id}/edit`)}
            >
              <Pencil />
              编辑
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleCopyEmail(row.email)}
            >
              复制邮箱
            </Button>
          </div>
        )}
      />
    </div>
  );
}
