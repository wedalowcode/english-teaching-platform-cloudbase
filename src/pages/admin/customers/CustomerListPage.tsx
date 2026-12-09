import { useNavigate } from "react-router";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import DataTable, {
  type DataTableColumn,
} from "@/components/common/DataTable";

import ListFilterBar from "@/components/common/ListFilterBar";

import { useListQuery } from "@/hooks/useListQuery";

import { useBusinessUser } from "@/contexts/BusinessUserContext";

import { usePermissions } from "@/contexts/PermissionContext";

import {
  getCustomerList,
} from "@/modules/customers/service";

import type {
  CustomerListItem,
} from "@/modules/customers/types";

import CustomerRowActions from "@/modules/customers/components/CustomerRowActions";

function createColumns(
  currentBusinessUserId: string | undefined
): DataTableColumn<CustomerListItem>[] {
  return [
  {
    key: "name",
    title: "客户姓名",
    width: "140px",
  },
  {
    key: "phone",
    title: "联系电话",
    width: "150px",
  },
  {
    key: "wechat",
    title: "微信号",
    width: "140px",
  },
  {
    key: "source",
    title: "客户来源",
    width: "160px",
  },
  {
    key: "owner_user_id",
    title: "归属代理",
    width: "140px",
    render: (row) =>
      row.owner?.name ??
      (row.owner_user_id === currentBusinessUserId
        ? "我"
        : "他人"),
  },
  {
    key: "created_at",
    title: "创建时间",
    width: "180px",
    render: (row) =>
      new Date(row.created_at).toLocaleString(),
  },
  ];
}

export default function CustomerListPage() {
  const navigate = useNavigate();

  const { can } = usePermissions();

  const { businessUser } = useBusinessUser();

  const columns = createColumns(businessUser?.id);

  const list = useListQuery<CustomerListItem>(
    getCustomerList,
    "客户列表加载失败"
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          客户管理
        </h2>

        <p className="text-sm text-muted-foreground">
          管理客户基本资料和客户归属
        </p>
      </div>

      <ListFilterBar>
        <Input
          placeholder="搜索客户姓名、电话或微信号"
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

        <Button onClick={list.search}>
          查询
        </Button>

        <Button
          variant="outline"
          onClick={list.clear}
        >
          重置
        </Button>
      </ListFilterBar>

      <div className="flex justify-end">
        {can("customers:create") && (
          <Button
            onClick={() =>
              navigate("/admin/customers/new")
            }
          >
            <Plus />
            新增客户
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
          <CustomerRowActions
            customer={row}
            onChanged={list.refresh}
          />
        )}
      />
    </div>
  );
}