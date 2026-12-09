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

import ListFilterBar from "@/components/common/ListFilterBar";

import { useListQuery } from "@/hooks/useListQuery";

import { usePermissions } from "@/contexts/PermissionContext";

import { getUserList } from "@/modules/users/service";

import type { UserListItem } from "@/modules/users/types";

import UserRowActions from "@/modules/users/components/UserRowActions";

import {
  BUSINESS_USER_STATUS,
  type BusinessUserStatus,
} from "@/modules/users/constants";
import { useNavigate } from "react-router";

import { Plus } from "lucide-react";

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

  const { can } = usePermissions();

  const list = useListQuery<UserListItem>(
    getUserList,
    "用户列表加载失败"
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          用户管理
        </h2>

        <p className="text-sm text-muted-foreground">
          管理平台业务用户和账号状态
        </p>
      </div>

      <ListFilterBar>
        <Input
          placeholder="搜索姓名、邮箱或手机号"
          className="w-full md:w-72"
          value={list.keyword}
          onChange={(event) =>
            list.setKeyword(event.target.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              list.search();
            }
          }}
        />

        <Select
          value={list.status}
          items={statusOptions}
          onValueChange={(value) =>
            list.setStatus(value ?? "all")
          }
        >
          <SelectTrigger className="w-36">
            <SelectValue placeholder="用户状态" />
          </SelectTrigger>

          <SelectContent>
            {statusOptions.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button onClick={list.search}>查询</Button>

        <Button variant="outline" onClick={list.clear}>
          重置
        </Button>
      </ListFilterBar>

      <div className="flex justify-end">
        {can("users:create") && (
          <Button onClick={() => navigate("/admin/users/new")}>
            <Plus />
            新增用户
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={list.data}
        rowKey={(row) => row.id}
        loading={list.loading}
        total={list.total}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        onPageSizeChange={list.changePageSize}
        actions={(row) => (
          <UserRowActions
            user={row}
            onChanged={list.refresh}
          />
        )}
      />
    </div>
  );
}
