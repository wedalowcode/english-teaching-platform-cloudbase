import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import {
  ArrowLeft,
  Save,
  Search,
  X,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Checkbox } from "@/components/ui/checkbox";

import { Input } from "@/components/ui/input";

import {
  permissionModuleLabels,
} from "@/modules/permissions/constants";

import RoleDataScopesContent from "@/modules/roles/components/RoleDataScopesContent";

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

type PermissionFilter =
  | "all"
  | "granted"
  | "ungranted"
  | "disabled";

const permissionFilters: {
  value: PermissionFilter;
  label: string;
}[] = [
  { value: "all", label: "全部权限" },
  { value: "granted", label: "已授权" },
  { value: "ungranted", label: "未授权" },
  { value: "disabled", label: "已停用" },
];

// 基础权限只包含查看类动作，其他动作归入操作权限
const basicPermissionActions = new Set([
  "list",
  "detail",
]);

function getPermissionAction(code: string) {
  return code.split(":")[1] ?? "";
}

function getModuleLabel(module: string) {
  return permissionModuleLabels[module] ?? module;
}

function matchesKeyword(
  permission: PermissionItem,
  keyword: string
) {
  const normalized = keyword.trim().toLowerCase();

  if (!normalized) {
    return true;
  }

  return [
    permission.name,
    permission.code,
    permission.module,
    getModuleLabel(permission.module),
    permission.description ?? "",
  ].some((value) =>
    value.toLowerCase().includes(normalized)
  );
}

// 模块内按基础权限和操作权限分组，没有内容的组不展示
function splitPermissions(
  permissions: PermissionItem[]
) {
  const basic: PermissionItem[] = [];
  const operation: PermissionItem[] = [];

  permissions.forEach((permission) => {
    if (
      basicPermissionActions.has(
        getPermissionAction(permission.code)
      )
    ) {
      basic.push(permission);
    } else {
      operation.push(permission);
    }
  });

  return [
    { key: "basic", title: "基础权限", items: basic },
    { key: "operation", title: "操作权限", items: operation },
  ].filter((group) => group.items.length > 0);
}

// 顶部搜索与筛选
function PermissionToolbar({
  keyword,
  filter,
  resultCount,
  onKeywordChange,
  onFilterChange,
}: {
  keyword: string;
  filter: PermissionFilter;
  resultCount: number;
  onKeywordChange: (value: string) => void;
  onFilterChange: (value: PermissionFilter) => void;
}) {
  const searching = keyword.trim() !== "";

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />

        <Input
          value={keyword}
          onChange={(event) =>
            onKeywordChange(event.target.value)
          }
          placeholder="搜索权限名称、编码或模块..."
          className="pr-9 pl-9"
        />

        {searching && (
          <button
            type="button"
            aria-label="清空搜索"
            onClick={() => onKeywordChange("")}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">
          筛选
        </span>

        {permissionFilters.map((item) => (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant={
              filter === item.value
                ? "default"
                : "outline"
            }
            onClick={() => onFilterChange(item.value)}
          >
            {item.label}
          </Button>
        ))}

        {searching && (
          <span className="ml-auto text-xs text-muted-foreground">
            匹配 {resultCount} 项权限
          </span>
        )}
      </div>
    </div>
  );
}

type ModuleStat = {
  module: string;
  total: number;
  granted: number;
  changed: boolean;
};

// 左侧模块导航
function PermissionModuleList({
  modules,
  activeModule,
  searching,
  totalAll,
  grantedAll,
  onSelect,
}: {
  modules: ModuleStat[];
  activeModule: string;
  searching: boolean;
  totalAll: number;
  grantedAll: number;
  onSelect: (module: string) => void;
}) {
  return (
    <aside className="lg:sticky lg:top-4 lg:self-start">
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b bg-muted/40 px-4 py-3 text-sm font-medium">
          权限模块
        </div>

        <div className="max-h-[60vh] space-y-1 overflow-y-auto p-2">
          {modules.map((item) => {
            const active =
              !searching && item.module === activeModule;

            return (
              <button
                key={item.module}
                type="button"
                onClick={() => onSelect(item.module)}
                className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-muted font-medium"
                    : "hover:bg-muted/60"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">
                  {getModuleLabel(item.module)}
                </span>

                {item.changed && (
                  <span
                    aria-label="有未保存修改"
                    className="size-1.5 shrink-0 rounded-full bg-amber-500"
                  />
                )}

                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {item.granted}/{item.total}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t px-4 py-3 text-xs text-muted-foreground">
          共 {modules.length} 个模块 · 已选 {grantedAll}/
          {totalAll}
        </div>
      </div>
    </aside>
  );
}

// 单项权限
function PermissionRow({
  permission,
  checked,
  readOnly,
  saving,
  onToggle,
}: {
  permission: PermissionItem;
  checked: boolean;
  readOnly: boolean;
  saving: boolean;
  onToggle: (permission: PermissionItem, checked: boolean) => void;
}) {
  // 停用且未授权的权限不能勾选，但已授权的仍允许取消
  const disabled =
    readOnly ||
    saving ||
    (permission.status !== "active" && !checked);

  return (
    <label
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
          onToggle(permission, value === true)
        }
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">
            {permission.name}
          </span>

          {checked && (
            <Badge variant="secondary">已授权</Badge>
          )}

          {permission.status === "disabled" && (
            <Badge variant="outline">已停用</Badge>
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
}

// 右侧模块内容
function PermissionModulePanel({
  module,
  permissions,
  fullPermissions,
  selectedSet,
  readOnly,
  saving,
  emptyHint,
  onToggle,
  onToggleModule,
}: {
  module: string;
  permissions: PermissionItem[];
  fullPermissions: PermissionItem[];
  selectedSet: Set<string>;
  readOnly: boolean;
  saving: boolean;
  emptyHint: string;
  onToggle: (permission: PermissionItem, checked: boolean) => void;
  onToggleModule: (
    permissions: PermissionItem[],
    checked: boolean
  ) => void;
}) {
  const activePermissions = fullPermissions.filter(
    (item) => item.status === "active"
  );

  const selectedActiveCount = activePermissions.filter(
    (item) => selectedSet.has(item.id)
  ).length;

  const allChecked =
    activePermissions.length > 0 &&
    selectedActiveCount === activePermissions.length;

  const indeterminate =
    selectedActiveCount > 0 && !allChecked;

  const groups = splitPermissions(permissions);

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
        {/* 全选始终作用于整个模块，而不是当前搜索结果 */}
        <Checkbox
          checked={allChecked}
          indeterminate={indeterminate}
          disabled={
            readOnly ||
            saving ||
            activePermissions.length === 0
          }
          onCheckedChange={(checked) =>
            onToggleModule(
              fullPermissions,
              checked === true
            )
          }
        />

        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {getModuleLabel(module)}
          </div>

          <div className="text-xs text-muted-foreground">
            {module}
          </div>
        </div>

        <span className="text-xs text-muted-foreground">
          已选 {selectedActiveCount} /{" "}
          {activePermissions.length}
        </span>
      </div>

      <div className="divide-y">
        {groups.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            {emptyHint}
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.key}>
              <div className="bg-muted/20 px-4 py-2 text-xs font-medium text-muted-foreground">
                {group.title}（{group.items.length}）
              </div>

              {group.items.map((permission) => (
                <PermissionRow
                  key={permission.id}
                  permission={permission}
                  checked={selectedSet.has(permission.id)}
                  readOnly={readOnly}
                  saving={saving}
                  onToggle={onToggle}
                />
              ))}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

// 底部固定保存栏
function PermissionSaveBar({
  count,
  hasChanged,
  saving,
  readOnly,
  onCancel,
  onSave,
}: {
  count: number;
  hasChanged: boolean;
  saving: boolean;
  readOnly: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Badge variant="secondary">
          已选择 {count} 项权限
        </Badge>

        {hasChanged ? (
          <span className="text-amber-600">
            尚有未保存修改
          </span>
        ) : (
          <span className="text-muted-foreground">
            没有未保存的修改
          </span>
        )}
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={saving}
          onClick={onCancel}
        >
          取消
        </Button>

        <Button
          disabled={readOnly || !hasChanged || saving}
          onClick={onSave}
        >
          <Save />
          {saving ? "正在保存..." : "保存权限"}
        </Button>
      </div>
    </div>
  );
}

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

  const [keyword, setKeyword] = useState("");

  const [filter, setFilter] =
    useState<PermissionFilter>("all");

  const isSuperAdmin = data.role.code === "super_admin";

  // 按模块分组，模块顺序沿用权限目录顺序
  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();

    data.permissions.forEach((permission) => {
      const items = groups.get(permission.module) ?? [];

      items.push(permission);

      groups.set(permission.module, items);
    });

    return Array.from(groups.entries());
  }, [data.permissions]);

  const modules = useMemo(
    () => groupedPermissions.map(([module]) => module),
    [groupedPermissions]
  );

  const [activeModule, setActiveModule] = useState(
    modules[0] ?? ""
  );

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

  const searching =
    keyword.trim() !== "" || filter !== "all";

  // 模块统计：仅统计有效权限，同时标记该模块是否有未保存修改
  const moduleStats = useMemo<ModuleStat[]>(() => {
    return groupedPermissions.map(
      ([module, permissions]) => {
        const activePermissions = permissions.filter(
          (item) => item.status === "active"
        );

        const granted = activePermissions.filter(
          (item) => selectedSet.has(item.id)
        ).length;

        const changed = permissions.some(
          (item) =>
            selectedSet.has(item.id) !==
            originalSet.has(item.id)
        );

        return {
          module,
          total: activePermissions.length,
          granted,
          changed,
        };
      }
    );
  }, [groupedPermissions, selectedSet, originalSet]);

  const totalActive = useMemo(
    () =>
      data.permissions.filter(
        (item) => item.status === "active"
      ).length,
    [data.permissions]
  );

  // 搜索或筛选时按模块展示匹配结果，否则只展示当前模块
  const visibleGroups = useMemo(() => {
    const source = searching
      ? groupedPermissions
      : groupedPermissions.filter(
          ([module]) => module === activeModule
        );

    return source
      .map(([module, permissions]) => {
        const matched = permissions.filter((item) => {
          if (!matchesKeyword(item, keyword)) {
            return false;
          }

          if (filter === "granted") {
            return selectedSet.has(item.id);
          }

          if (filter === "ungranted") {
            return !selectedSet.has(item.id);
          }

          if (filter === "disabled") {
            return item.status === "disabled";
          }

          return true;
        });

        return [module, matched] as const;
      })
      .filter(([, permissions]) => permissions.length > 0);
  }, [
    searching,
    groupedPermissions,
    activeModule,
    keyword,
    filter,
    selectedSet,
  ]);

  const resultCount = visibleGroups.reduce(
    (total, [, permissions]) => total + permissions.length,
    0
  );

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

  // 查找模块的查看权限（不区分状态）
  function findListPermission(module: string) {
    return data.permissions.find(
      (item) => item.code === `${module}:list`
    );
  }

  // 查看权限不可用时给出提示并阻止勾选
  function blockUnavailableListPermission(module: string) {
    toast.warning(
      `「${getModuleLabel(module)}」模块的查看权限当前不可用，请先处理权限目录后再配置该模块的操作权限。`
    );
  }

  // 单项选择，勾选操作权限时自动补齐当前模块的查看权限
  function handlePermissionChange(
    permission: PermissionItem,
    checked: boolean
  ) {
    if (!checked) {
      setSelectedIds((previous) => {
        const next = new Set(previous);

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

        return Array.from(next);
      });

      return;
    }

    // 停用的权限不能重新授权
    if (permission.status !== "active") {
      return;
    }

    const listPermission = findListPermission(
      permission.module
    );

    const isListPermission =
      permission.code === `${permission.module}:list`;

    // 查看权限已停用或不存在时，直接阻止勾选
    if (
      !isListPermission &&
      (!listPermission || listPermission.status !== "active")
    ) {
      blockUnavailableListPermission(permission.module);
      return;
    }

    setSelectedIds((previous) => {
      const next = new Set(previous);

      next.add(permission.id);

      if (listPermission) {
        next.add(listPermission.id);
      }

      return Array.from(next);
    });
  }

  // 模块全选和取消全选
  function handleModuleChange(
    permissions: PermissionItem[],
    checked: boolean
  ) {
    if (checked) {
      // 模块的查看权限不可用时，全选同样会产生依赖缺失
      const listPermission = findListPermission(
        permissions[0]?.module ?? ""
      );

      if (
        !listPermission ||
        listPermission.status !== "active"
      ) {
        blockUnavailableListPermission(
          permissions[0]?.module ?? ""
        );
        return;
      }
    }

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

  // 切换模块时退出搜索和筛选，恢复模块视图
  function handleSelectModule(module: string) {
    setActiveModule(module);
    setKeyword("");
    setFilter("all");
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
      // 保存失败保留当前勾选状态，仅提示原因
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
    <div className="space-y-4">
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

      {/* 页面说明 */}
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

      <PermissionToolbar
        keyword={keyword}
        filter={filter}
        resultCount={resultCount}
        onKeywordChange={setKeyword}
        onFilterChange={setFilter}
      />

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <PermissionModuleList
          modules={moduleStats}
          activeModule={activeModule}
          searching={searching}
          totalAll={totalActive}
          grantedAll={
            moduleStats.reduce(
              (total, item) => total + item.granted,
              0
            )
          }
          onSelect={handleSelectModule}
        />

        <div className="min-w-0 space-y-4">
          {data.permissions.length === 0 ? (
            <div className="rounded-lg border py-12 text-center text-sm text-muted-foreground">
              暂无权限目录
            </div>
          ) : visibleGroups.length === 0 ? (
            <div className="rounded-lg border py-12 text-center text-sm text-muted-foreground">
              没有符合条件的权限
            </div>
          ) : (
            visibleGroups.map(([module, permissions]) => (
              <PermissionModulePanel
                key={module}
                module={module}
                permissions={permissions}
                fullPermissions={
                  groupedPermissions.find(
                    ([item]) => item === module
                  )?.[1] ?? permissions
                }
                selectedSet={selectedSet}
                readOnly={isSuperAdmin}
                saving={saving}
                emptyHint="当前筛选条件下没有匹配的权限"
                onToggle={handlePermissionChange}
                onToggleModule={handleModuleChange}
              />
            ))
          )}
        </div>
      </div>

      {/* 数据权限配置 */}
      <RoleDataScopesContent
        roleId={data.role.id}
        roleCode={data.role.code}
      />

      <PermissionSaveBar
        count={selectedIds.length}
        hasChanged={hasChanged}
        saving={saving}
        readOnly={isSuperAdmin}
        onCancel={requestLeave}
        onSave={() => void handleSave()}
      />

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
