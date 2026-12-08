import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import {
  ArrowLeft,
  Save,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Checkbox } from "@/components/ui/checkbox";

import {
  permissionModuleLabels,
} from "@/modules/permissions/constants";

import {
  saveRolePermissions,
} from "@/modules/roles/service";

import type {
  PermissionItem,
  RolePermissionPageData,
} from "@/modules/roles/types";

type RolePermissionsContentProps = {
  data: RolePermissionPageData;
  onBack: () => void;
  onSaved: () => Promise<void>;
};

export default function RolePermissionsContent({
  data,
  onBack,
  onSaved,
}: RolePermissionsContentProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    data.selectedPermissionIds
  );

  const [saving, setSaving] = useState(false);

  const [leaveOpen, setLeaveOpen] = useState(false);

  const isSuperAdmin = data.role.code === "super_admin";

  // 页面打开时的原始权限快照
  const originalSet = useMemo(
    () => new Set(data.selectedPermissionIds),
    [data.selectedPermissionIds]
  );

  // 当前选中的权限
  const selectedSet = useMemo(
    () => new Set(selectedIds),
    [selectedIds]
  );

  // 判断权限是否发生变化
  const hasChanged = useMemo(() => {
    return (
      selectedIds.length !== originalSet.size ||
      selectedIds.some((id) => !originalSet.has(id))
    );
  }, [selectedIds, originalSet]);

  // 按模块分组
  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();

    data.permissions.forEach((permission) => {
      const items = groups.get(permission.module) ?? [];

      items.push(permission);

      groups.set(permission.module, items);
    });

    return Array.from(groups.entries());
  }, [data.permissions]);

  // 有未保存修改时，关闭或刷新浏览器页签需要确认
  useEffect(() => {
    if (!hasChanged || saving) return;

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
  }, [hasChanged, saving]);

  // 页面内的返回操作，有未保存修改时先确认
  function requestLeave() {
    if (hasChanged && !saving) {
      setLeaveOpen(true);
      return;
    }

    onBack();
  }

  // 单项选择，勾选操作权限时自动补齐当前模块的查看权限
  function handlePermissionChange(
    permission: PermissionItem,
    checked: boolean
  ) {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (checked) {
        // 停用的权限不能重新授权
        if (permission.status !== "active") {
          return previous;
        }

        next.add(permission.id);

        // 操作权限依赖同模块的 list 权限
        const listPermission = data.permissions.find(
          (item) =>
            item.code === `${permission.module}:list` &&
            item.status === "active"
        );

        if (listPermission) {
          next.add(listPermission.id);
        }
      } else {
        next.delete(permission.id);

        // 取消查看权限时，同时取消该模块的其他权限
        if (
          permission.code === `${permission.module}:list`
        ) {
          data.permissions
            .filter(
              (item) => item.module === permission.module
            )
            .forEach((item) => {
              next.delete(item.id);
            });
        }
      }

      return Array.from(next);
    });
  }

  // 模块全选和取消全选
  function handleModuleChange(
    permissions: PermissionItem[],
    checked: boolean
  ) {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (checked) {
        permissions
          .filter((item) => item.status === "active")
          .forEach((item) => {
            next.add(item.id);
          });
      } else {
        // 取消全选时清除该模块全部授权，包括已停用的权限
        permissions.forEach((item) => {
          next.delete(item.id);
        });
      }

      return Array.from(next);
    });
  }

  // 保存权限差异
  async function handleSave() {
    if (isSuperAdmin || !hasChanged) {
      return;
    }

    // 本次新增的权限
    const addIds = selectedIds.filter(
      (id) => !originalSet.has(id)
    );

    // 本次移除的权限
    const removeIds = [...originalSet].filter(
      (id) => !selectedSet.has(id)
    );

    setSaving(true);

    try {
      await saveRolePermissions(
        data.role.id,
        addIds,
        removeIds
      );

      toast.success("角色权限保存成功");

      // 保存已经成功，刷新失败不能提示成"保存失败"
      try {
        await onSaved();
      } catch {
        toast.warning(
          "角色权限保存成功，但当前权限刷新失败，请重新加载。"
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "角色权限保存失败"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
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
            分配角色权限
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

      {/* 当前阶段说明 */}
      <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
        当前角色权限已接入系统菜单、路由、按钮及数据库访问控制。修改权限并保存后，相关授权将在权限刷新后生效。部分尚未开发的业务模块暂未接入权限控制。
      </div>

      {/* 角色停用提示 */}
      {data.role.status === "disabled" && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          角色已停用，配置的权限暂不生效。重新启用角色后，相关授权才会恢复。
        </div>
      )}

      {/* 超级管理员只读提示 */}
      {isSuperAdmin && (
        <div className="rounded-lg border bg-muted/30 p-4 text-sm">
          超级管理员拥有全部有效权限，不可修改。当前页面仅供查看。
        </div>
      )}

      {/* 修改自己所在角色的提醒 */}
      {!isSuperAdmin && (
        <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
          提醒：如果当前账号属于这个角色，修改该角色权限也会影响你自己的权限。移除权限可能导致当前账号失去相应操作能力。
        </div>
      )}

      {/* 权限统计和保存 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge variant="secondary">
          已配置 {selectedIds.length} 项权限
        </Badge>

        <Button
          disabled={
            isSuperAdmin ||
            !hasChanged ||
            saving
          }
          onClick={() => void handleSave()}
        >
          <Save />
          {saving ? "正在保存..." : "保存权限"}
        </Button>
      </div>

      {/* 权限模块 */}
      <div className="space-y-4">
        {groupedPermissions.length === 0 ? (
          <div className="rounded-lg border py-12 text-center text-sm text-muted-foreground">
            暂无权限目录
          </div>
        ) : (
          groupedPermissions.map(([module, permissions]) => {
            const activePermissions = permissions.filter(
              (item) => item.status === "active"
            );

            const selectedActiveCount =
              activePermissions.filter((item) =>
                selectedSet.has(item.id)
              ).length;

            const allChecked =
              activePermissions.length > 0 &&
              selectedActiveCount === activePermissions.length;

            const indeterminate =
              selectedActiveCount > 0 && !allChecked;

            return (
              <section
                key={module}
                className="overflow-hidden rounded-lg border bg-card"
              >
                {/* 模块标题 */}
                <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
                  <Checkbox
                    checked={allChecked}
                    indeterminate={indeterminate}
                    disabled={
                      isSuperAdmin ||
                      saving ||
                      activePermissions.length === 0
                    }
                    onCheckedChange={(checked) =>
                      handleModuleChange(
                        permissions,
                        checked === true
                      )
                    }
                  />

                  <div className="min-w-0 flex-1">
                    <div className="font-medium">
                      {permissionModuleLabels[module] ?? module}
                    </div>

                    <div className="text-xs text-muted-foreground">
                      {module}
                    </div>
                  </div>

                  <span className="text-xs text-muted-foreground">
                    已选 {selectedActiveCount} / {activePermissions.length}
                  </span>
                </div>

                {/* 权限列表 */}
                <div className="divide-y">
                  {permissions.map((permission) => {
                    const checked = selectedSet.has(
                      permission.id
                    );

                    const disabled =
                      isSuperAdmin ||
                      saving ||
                      (permission.status !== "active" && !checked);

                    return (
                      <label
                        key={permission.id}
                        className={`flex items-center gap-3 px-4 py-3 ${
                          disabled
                            ? "cursor-not-allowed opacity-60"
                            : "cursor-pointer hover:bg-muted/40"
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={(value) =>
                            handlePermissionChange(
                              permission,
                              value === true
                            )
                          }
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium">
                              {permission.name}
                            </span>

                            {checked && (
                              <Badge variant="secondary">
                                已授权
                              </Badge>
                            )}

                            {permission.status === "disabled" && (
                              <Badge variant="outline">
                                已停用
                              </Badge>
                            )}
                          </div>

                          <div className="mt-1 text-xs text-muted-foreground">
                            {permission.code}
                          </div>

                          {permission.description && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {permission.description}
                            </p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* 页面底部操作 */}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button
          variant="outline"
          disabled={saving}
          onClick={requestLeave}
        >
          取消
        </Button>

        <Button
          disabled={
            isSuperAdmin ||
            !hasChanged ||
            saving
          }
          onClick={() => void handleSave()}
        >
          <Save />
          {saving ? "正在保存..." : "保存权限"}
        </Button>
      </div>

      {/* 离开页面确认 */}
      <ConfirmDialog
        open={leaveOpen}
        title="放弃未保存的修改？"
        description="当前页面有尚未保存的权限变更。如果离开页面，这些修改将会丢失。"
        confirmText="放弃修改"
        destructive
        onOpenChange={setLeaveOpen}
        onConfirm={() => {
          setLeaveOpen(false);
          onBack();
        }}
      />
    </div>
  );
}