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

import { changeUserStatus, getUserList } from "@/modules/users/service";

import type { UserListItem, UserStatusAction } from "@/modules/users/types";

import {
  BUSINESS_USER_STATUS,
  type BusinessUserStatus,
} from "@/lib/business-user";
import { useNavigate } from "react-router";

import { Ban, CheckCircle2, Pencil, Plus } from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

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

  // 等待确认的状态操作
  const [pendingAction, setPendingAction] = useState<{
    user: UserListItem;
    action: UserStatusAction;
  } | null>(null);

  // 当前正在执行状态操作的用户 ID
  const [changingUserId, setChangingUserId] = useState<string | null>(null);

  // 操作完成后通过改变该值重新加载列表
  const [refreshKey, setRefreshKey] = useState(0);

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
  }, [searchKeyword, searchStatus, page, pageSize, refreshKey]);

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

  // 点击启用或禁用，先打开确认对话框
  function requestChangeStatus(user: UserListItem, action: UserStatusAction) {
    setPendingAction({ user, action });
  }

  // 确认之后执行
  async function handleConfirmChange() {
    if (!pendingAction) return;

    const { user, action } = pendingAction;

    setChangingUserId(user.id);

    try {
      const result = await changeUserStatus(user.id, action);

      toast.success(result.message);

      // 操作成功后重新加载列表
      setRefreshKey((value) => value + 1);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : action === "disable"
            ? "禁用用户失败"
            : "启用用户失败",
      );
    } finally {
      setChangingUserId(null);
      setPendingAction(null);
    }
  }

  const isDisableAction = pendingAction?.action === "disable";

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

            {row.status === BUSINESS_USER_STATUS.ACTIVE && (
              <Button
                variant="ghost"
                size="sm"
                disabled={changingUserId !== null}
                onClick={() => requestChangeStatus(row, "disable")}
              >
                <Ban />
                {changingUserId === row.id ? "处理中..." : "禁用"}
              </Button>
            )}

            {row.status === BUSINESS_USER_STATUS.DISABLED && (
              <Button
                variant="ghost"
                size="sm"
                disabled={changingUserId !== null}
                onClick={() => requestChangeStatus(row, "enable")}
              >
                <CheckCircle2 />
                {changingUserId === row.id ? "处理中..." : "启用"}
              </Button>
            )}

            {row.status === BUSINESS_USER_STATUS.PENDING && (
              <span className="px-2 text-xs text-muted-foreground">
                等待账号绑定
              </span>
            )}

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
      <ConfirmDialog
  open={pendingAction !== null}
  title={isDisableAction ? "禁用用户" : "启用用户"}
  description={
    pendingAction
      ? isDisableAction
        ? `确定要禁用用户「${pendingAction.user.name}」吗？禁用后，该用户将无法登录英语教学平台。`
        : `确定要启用用户「${pendingAction.user.name}」吗？启用后，该用户可以重新登录英语教学平台。`
      : ""
  }
  confirmText={isDisableAction ? "确认禁用" : "确认启用"}
  destructive={isDisableAction}
  loading={changingUserId !== null}
  onOpenChange={(open) => {
    // 操作执行期间，不允许关闭对话框
    if (!open && changingUserId === null) {
      setPendingAction(null);
    }
  }}
  onConfirm={() => void handleConfirmChange()}
/>
    </div>
  );
}
