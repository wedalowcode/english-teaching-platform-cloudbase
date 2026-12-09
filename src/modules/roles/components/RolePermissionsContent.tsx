import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import {
  Save,
  Search,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import StickyActionBar from "@/components/common/StickyActionBar";

import { Checkbox } from "@/components/ui/checkbox";

import { Input } from "@/components/ui/input";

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
  onSaved: () => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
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
    <Card className="gap-3 p-4">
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
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="清空搜索"
            onClick={() => onKeywordChange("")}
            className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
          >
            <X className="size-4" />
          </Button>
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
    </Card>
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
      <Card size="sm" className="gap-0">
        <CardHeader className="border-b bg-muted/40 px-4 py-3">
          <CardTitle className="text-sm font-medium">
            权限模块
          </CardTitle>
        </CardHeader>

        <CardContent className="max-h-[60vh] space-y-1 overflow-y-auto p-2">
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
        </CardContent>

        <CardFooter className="border-t bg-transparent px-4 py-3 text-xs text-muted-foreground">
          共 {modules.length} 个模块 · 已选 {grantedAll}/
          {totalAll}
        </CardFooter>
      </Card>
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
    <Card size="sm" className="gap-0">
      <CardHeader className="flex flex-row items-center gap-3 border-b bg-muted/40 px-4 py-3">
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
      </CardHeader>

      <CardContent className="divide-y p-0">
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
      </CardContent>
    </Card>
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
    <StickyActionBar>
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
          disabled={saving || !hasChanged}
          onClick={onCancel}
        >
          取消修改
        </Button>

        <Button
          disabled={readOnly || !hasChanged || saving}
          onClick={onSave}
        >
          <Save />
          {saving ? "正在保存..." : "保存功能权限"}
        </Button>
      </div>
    </StickyActionBar>
  );
}

export default function RolePermissionsContent({
  data,
  onSaved,
  onDirtyChange,
}: RolePermissionsContentProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    data.selectedPermissionIds
  );

  const [saving, setSaving] = useState(false);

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

  // 把未保存状态同步给页面，参与统一的离开保护
  useEffect(() => {
    onDirtyChange(hasChanged);
  }, [hasChanged, onDirtyChange]);

  // 放弃当前修改，恢复到打开页面时的权限快照
  function handleCancel() {
    setSelectedIds(Array.from(originalSet));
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
            <Card className="py-12 text-center text-sm text-muted-foreground">
              暂无权限目录
            </Card>
          ) : visibleGroups.length === 0 ? (
            <Card className="py-12 text-center text-sm text-muted-foreground">
              没有符合条件的权限
            </Card>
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

      <PermissionSaveBar
        count={selectedIds.length}
        hasChanged={hasChanged}
        saving={saving}
        readOnly={isSuperAdmin}
        onCancel={handleCancel}
        onSave={() => void handleSave()}
      />
    </div>
  );
}
