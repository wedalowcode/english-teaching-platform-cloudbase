import { useCallback, useEffect, useState } from "react";

import {
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";

import { ArrowLeft } from "lucide-react";

import { toast } from "sonner";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { Button } from "@/components/ui/button";

import {
  getRolePermissionPageData,
} from "@/modules/roles/service";

import {
  usePermissions,
} from "@/contexts/PermissionContext";

import type {
  RolePermissionPageData,
} from "@/modules/roles/types";

import RoleDataScopesContent from "@/modules/roles/components/RoleDataScopesContent";

import RolePermissionsContent from "@/modules/roles/components/RolePermissionsContent";

type PermissionTab = "functional" | "data";

export default function RolePermissionsPage() {
  const { id } = useParams<{ id: string }>();

  const navigate = useNavigate();

  const { refresh, can } = usePermissions();

  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] =
    useState<RolePermissionPageData | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // 功能权限保存后用于重置内容组件的内部状态
  const [permVersion, setPermVersion] = useState(0);

  const [functionalDirty, setFunctionalDirty] = useState(false);

  const [dataDirty, setDataDirty] = useState(false);

  const [leaveOpen, setLeaveOpen] = useState(false);

  const canAssignDataScopes = can("roles:assign_data_scopes");

  // 两个工作区的未保存修改都要参与离开保护
  const dirty =
    functionalDirty || (canAssignDataScopes && dataDirty);

  const requestedTab = searchParams.get("tab");

  const tab: PermissionTab =
    canAssignDataScopes && requestedTab === "data"
      ? "data"
      : "functional";

  const reload = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;

      if (!id) {
        setError("角色 ID 不存在");
        setData(null);
        return;
      }

      if (!silent) {
        setLoading(true);
      }

      setError("");

      try {
        const result = await getRolePermissionPageData(id);

        if (!result) {
          setData(null);
          setError("角色不存在");
          return;
        }

        setData(result);
        setPermVersion((current) => current + 1);
      } catch (err) {
        if (silent) {
          toast.warning(
            "权限已保存，但页面数据刷新失败，请手动刷新页面。"
          );
          return;
        }

        setData(null);

        setError(
          err instanceof Error
            ? err.message
            : "角色权限加载失败"
        );
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 首次加载需要先进入 loading 状态
    void reload();
  }, [reload]);

  // 任一工作区有未保存修改时，关闭或刷新浏览器页签需要确认
  useEffect(() => {
    if (!dirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      handleBeforeUnload
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        handleBeforeUnload
      );
    };
  }, [dirty]);

  async function handleSaved() {
    // 保存后重新加载数据库中的真实数据
    await reload({ silent: true });

    // 当前用户可能修改了自己所在角色的权限
    // 同步刷新共享权限状态
    await refresh();
  }

  function changeTab(next: PermissionTab) {
    const params = new URLSearchParams(searchParams);

    if (next === "functional") {
      params.delete("tab");
    } else {
      params.set("tab", next);
    }

    setSearchParams(params, { replace: true });
  }

  function requestLeave() {
    if (dirty) {
      setLeaveOpen(true);
      return;
    }

    navigate("/admin/roles");
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        正在加载权限配置...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-destructive">
          {error || "权限配置数据不存在"}
        </p>

        <button
          className="text-sm underline"
          onClick={() => navigate("/admin/roles")}
        >
          返回角色列表
        </button>
      </div>
    );
  }

  const isSuperAdmin = data.role.code === "super_admin";

  const tabs: {
    key: PermissionTab;
    label: string;
    changed: boolean;
  }[] = [
    {
      key: "functional",
      label: "功能权限",
      changed: functionalDirty,
    },
    ...(canAssignDataScopes
      ? [
          {
            key: "data" as const,
            label: "数据范围",
            changed: dataDirty,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* 页头：返回与角色信息 */}
      <div className="space-y-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={requestLeave}
          >
            <ArrowLeft />
            返回角色列表
          </Button>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            角色权限
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            当前角色：{data.role.name}
          </p>

          {data.role.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {data.role.description}
            </p>
          )}
        </div>
      </div>

      {/* 强提示保留，其余说明收敛为一行 */}
      {data.role.status === "disabled" && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          角色已停用，配置的权限暂不生效。重新启用角色后，相关授权才会恢复。
        </div>
      )}

      {isSuperAdmin && (
        <div className="rounded-lg border bg-muted/30 p-4 text-sm">
          超级管理员拥有全部有效权限，不可修改。当前页面仅供查看。
        </div>
      )}

      {!isSuperAdmin && (
        <p className="text-xs text-muted-foreground">
          权限已接入菜单、路由与数据库访问控制，保存后生效；若当前账号属于此角色，修改会同时影响自己的权限。
        </p>
      )}

      {/* 一级 Tab：功能权限 / 数据范围 */}
      <div
        role="tablist"
        aria-label="权限配置分类"
        className="inline-flex rounded-lg border bg-muted/40 p-1"
      >
        {tabs.map((item) => {
          const active = item.key === tab;

          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeTab(item.key)}
              className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}

              {item.changed && (
                <span
                  aria-label="有未保存修改"
                  className="size-1.5 rounded-full bg-amber-500"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 两个工作区保持挂载，切换 Tab 不会丢失未保存的编辑 */}
      <div hidden={tab !== "functional"}>
        <RolePermissionsContent
          key={`functional-${permVersion}`}
          data={data}
          onSaved={handleSaved}
          onDirtyChange={setFunctionalDirty}
        />
      </div>

      {canAssignDataScopes && (
        <div hidden={tab !== "data"}>
          <RoleDataScopesContent
            roleId={data.role.id}
            roleCode={data.role.code}
            onDirtyChange={setDataDirty}
          />
        </div>
      )}

      {/* 离开页面确认：覆盖两个工作区的未保存修改 */}
      <ConfirmDialog
        open={leaveOpen}
        title="放弃未保存的修改？"
        description="当前页面有尚未保存的权限变更。如果离开页面，这些修改将会丢失。"
        confirmText="放弃修改"
        destructive
        onOpenChange={setLeaveOpen}
        onConfirm={() => {
          setLeaveOpen(false);
          navigate("/admin/roles");
        }}
      />
    </div>
  );
}
