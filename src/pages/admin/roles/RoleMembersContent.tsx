import { useEffect, useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import { ArrowLeft, Plus } from "lucide-react";

import PageLoading from "@/components/common/PageLoading";

import PageMessage from "@/components/common/PageMessage";

import DataTable, {
  type DataTableColumn,
} from "@/components/common/DataTable";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { usePermissions } from "@/contexts/PermissionContext";

import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { useListQuery } from "@/hooks/useListQuery";

import {
  getRoleSummary,
  getRoleMemberList,
  removeRoleMember,
} from "@/modules/roles/service";

import type {
  RoleMemberItem,
  RoleSummary,
} from "@/modules/roles/types";

import SelectRoleMembersDialog from "@/modules/roles/components/SelectRoleMembersDialog";

const columns: DataTableColumn<RoleMemberItem>[] = [
  {
    key: "email",
    title: "邮箱",
    width: "220px",
  },
  {
    key: "name",
    title: "姓名",
    width: "140px",
  },
  {
    key: "phone",
    title: "手机号",
    width: "140px",
    render: (row) => row.phone || "-",
  },
  {
    key: "status",
    title: "用户状态",
    width: "110px",
    render: (row) => {
      const labels = {
        pending: "待开通",
        active: "正常",
        disabled: "已禁用",
      };

      return (
        <Badge
          variant={
            row.status === "active"
              ? "default"
              : "secondary"
          }
        >
          {labels[row.status]}
        </Badge>
      );
    },
  },
  {
    key: "assigned_by",
    title: "添加人 UID",
    width: "240px",
    render: (row) => row.assigned_by || "系统迁移",
  },
  {
    key: "created_at",
    title: "加入时间",
    width: "180px",
    render: (row) =>
      new Date(row.created_at).toLocaleString(),
  },
];

export default function RoleMembersContent({
  id,
}: {
  id: string;
}) {
  const navigate = useNavigate();

  const { can } = usePermissions();

  const [role, setRole] = useState<RoleSummary | null>(null);

  const [loadingRole, setLoadingRole] = useState(true);

  const [loadError, setLoadError] = useState(false);

  const [addOpen, setAddOpen] = useState(false);

  const [memberToRemove, setMemberToRemove] =
    useState<RoleMemberItem | null>(null);

  const [removing, setRemoving] = useState(false);

  const list = useListQuery<RoleMemberItem>(
    (params) => getRoleMemberList(id, params),
    "角色成员列表加载失败"
  );

  useEffect(() => {
    let cancelled = false;

    async function loadRole() {
      setLoadingRole(true);
      setLoadError(false);

      try {
        const result = await getRoleSummary(id);

        if (cancelled) return;

        setRole(result);
      } catch {
        if (cancelled) return;

        setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoadingRole(false);
        }
      }
    }

    void loadRole();

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleRemove() {
    if (!memberToRemove) return;

    setRemoving(true);

    try {
      await removeRoleMember(id, memberToRemove.user_id);

      toast.success("成员已移除");

      setMemberToRemove(null);

      list.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "移除成员失败"
      );
    } finally {
      setRemoving(false);
    }
  }

  function backToList() {
    navigate("/admin/roles");
  }

  if (loadingRole) {
    return <PageLoading />;
  }

  if (loadError) {
    return (
      <PageMessage
        destructive
        message="角色信息加载失败，请返回角色列表重试。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  if (!role) {
    return (
      <PageMessage
        message="角色不存在，或者当前账号没有查看权限。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回角色列表"
          onClick={backToList}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {role.name}的成员管理
          </h2>

          <p className="text-sm text-muted-foreground">
            {role.description || "暂无角色描述"}
          </p>
        </div>
      </div>

      <Alert>
        <AlertDescription>
          角色成员用于维护角色与用户的归属关系，成员会继承该角色已配置的功能权限与数据范围。
        </AlertDescription>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {can("users:assign_role") && (
          <Button onClick={() => setAddOpen(true)}>
            <Plus />
            添加成员
          </Button>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={list.keyword}
            onChange={(event) =>
              list.setKeyword(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                list.search();
              }
            }}
            placeholder="搜索邮箱或姓名"
            className="w-64"
          />

          <Button onClick={list.search}>查询</Button>

          <Button variant="outline" onClick={list.clear}>
            重置
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={list.data}
        rowKey={(row) => row.user_id}
        loading={list.loading}
        total={list.total}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        onPageSizeChange={list.changePageSize}
        actions={(row) =>
          can("users:assign_role") ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={removing}
              onClick={() => setMemberToRemove(row)}
            >
              移除
            </Button>
          ) : null
        }
      />

      <ConfirmDialog
        open={memberToRemove !== null}
        title="移除角色成员"
        description={
          memberToRemove
            ? `确定将「${memberToRemove.name}」从「${role.name}」角色中移除吗？`
            : ""
        }
        confirmText="确认移除"
        destructive
        loading={removing}
        onOpenChange={(open) => {
          if (!open && !removing) {
            setMemberToRemove(null);
          }
        }}
        onConfirm={() => void handleRemove()}
      />

      <SelectRoleMembersDialog
        open={addOpen}
        roleId={id}
        onOpenChange={setAddOpen}
        onSuccess={() => {
          list.refresh();
        }}
      />
    </div>
  );
}