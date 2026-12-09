import { useNavigate } from "react-router";

import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import DataTable, {
  type DataTableColumn,
} from "@/components/common/DataTable";

import ListFilterBar from "@/components/common/ListFilterBar";

import { useListQuery } from "@/hooks/useListQuery";

import RoleRowActions from "@/modules/roles/components/RoleRowActions";

import { getRoleList } from "@/modules/roles/service";

import type {
  RoleListItem,
  RoleStatus,
} from "@/modules/roles/types";

const statusLabels: Record<RoleStatus, string> = {
  active: "启用",
  disabled: "停用",
};

const statusOptions = [
  { value: "all", label: "全部状态" },
  { value: "active", label: statusLabels.active },
  { value: "disabled", label: statusLabels.disabled },
];

const columns: DataTableColumn<RoleListItem>[] = [
  {
    key: "name",
    title: "角色名称",
    width: "160px",
  },
  {
    key: "code",
    title: "角色编码",
    width: "220px",
    render: (row) => (
      <div className="flex items-center gap-2">
        <span>{row.code}</span>

        {row.is_system && (
          <Badge variant="outline">内置</Badge>
        )}
      </div>
    ),
  },
  {
    key: "description",
    title: "角色描述",
    width: "260px",
    render: (row) => row.description || "-",
  },
  {
    key: "status",
    title: "状态",
    width: "100px",
    render: (row) => (
      <Badge
        variant={
          row.status === "active" ? "default" : "secondary"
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
    render: (row) =>
      new Date(row.created_at).toLocaleString(),
  },
];

export default function RoleListPage() {
  const navigate = useNavigate();

  const list = useListQuery<RoleListItem>(
    getRoleList,
    "角色列表加载失败"
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          角色管理
        </h2>

        <p className="text-sm text-muted-foreground">
          管理平台业务角色及角色状态
        </p>
      </div>

      <ListFilterBar>
        <Input
          placeholder="搜索角色名称或编码"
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
            <SelectValue placeholder="角色状态" />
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
        <Button onClick={() => navigate("/admin/roles/new")}>
          <Plus />
          新增角色
        </Button>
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
          <RoleRowActions
            role={row}
            onChanged={list.refresh}
          />
        )}
      />
    </div>
  );
}