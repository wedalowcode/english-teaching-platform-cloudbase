import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { usePermissions } from "@/contexts/PermissionContext";

import {
  getRoleDataScopes,
  saveRoleDataScopes,
} from "@/modules/roles/service";

import type {
  DataScope,
  RoleDataScopeInput,
} from "@/modules/roles/types";

// 本篇先只接入客户管理，后续模块在这里扩展
const dataScopeModules = [
  {
    module: "customers",
    label: "客户管理",
  },
];

const dataScopeOptions: {
  value: DataScope;
  label: string;
}[] = [
  {
    value: "none",
    label: "无权访问",
  },
  {
    value: "own",
    label: "自己的数据",
  },
  {
    value: "all",
    label: "全部数据",
  },
];

type Props = {
  roleId: string;
  roleCode: string;
};

export default function RoleDataScopesContent({
  roleId,
  roleCode,
}: Props) {
  const { can } = usePermissions();

  const readOnly =
    roleCode === "super_admin" ||
    !can("roles:assign_data_scopes");

  const [scopes, setScopes] = useState<RoleDataScopeInput[]>([]);

  const [originalScopes, setOriginalScopes] = useState<
    RoleDataScopeInput[]
  >([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const data = await getRoleDataScopes(roleId);

        if (cancelled) return;

        // 当前版本只配置客户管理，未配置时默认拒绝
        const customers = data.find(
          (item) => item.module === "customers"
        );

        const initial: RoleDataScopeInput[] = [
          {
            module: "customers",
            view_scope: customers?.view_scope ?? "none",
            edit_scope: customers?.edit_scope ?? "none",
          },
        ];

        setScopes(initial);
        setOriginalScopes(initial);
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error
            ? err.message
            : "数据权限加载失败";

        setError(message);

        toast.error(message);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [roleId]);

  const hasChanged = useMemo(
    () =>
      JSON.stringify(scopes) !==
      JSON.stringify(originalScopes),
    [scopes, originalScopes]
  );

  function updateScope(
    module: string,
    field: "view_scope" | "edit_scope",
    value: DataScope
  ) {
    setScopes((previous) =>
      previous.map((item) => {
        if (item.module !== module) {
          return item;
        }

        const next = {
          ...item,
          [field]: value,
        };

        // 查看范围变小，修改范围也必须同步调整
        if (
          field === "view_scope" &&
          value !== "all" &&
          next.edit_scope === "all"
        ) {
          next.edit_scope = value === "own" ? "own" : "none";
        }

        // 修改范围不能超过查看范围
        if (
          field === "edit_scope" &&
          value === "all" &&
          next.view_scope !== "all"
        ) {
          toast.warning(
            "查看范围为自己的数据时，不能修改全部数据"
          );

          return item;
        }

        if (
          field === "edit_scope" &&
          value === "own" &&
          next.view_scope === "none"
        ) {
          toast.warning(
            "没有查看权限时，不能修改自己的数据"
          );

          return item;
        }

        return next;
      })
    );
  }

  async function handleSave() {
    if (readOnly || !hasChanged) {
      return;
    }

    setSaving(true);

    try {
      await saveRoleDataScopes(roleId, scopes);

      setOriginalScopes(scopes);

      toast.success("数据权限保存成功");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "数据权限保存失败"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
        正在加载数据权限...
      </div>
    );
  }

  if (error && scopes.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
        <p>{error}</p>

        <Button
          variant="outline"
          size="sm"
          onClick={() => window.location.reload()}
        >
          重新加载
        </Button>
      </div>
    );
  }

  return (
    <section className="space-y-4 rounded-lg border bg-card p-4">
      <div>
        <h3 className="text-lg font-semibold">数据权限配置</h3>

        <p className="mt-1 text-sm text-muted-foreground">
          配置当前角色在不同业务模块中的数据访问范围。
        </p>
      </div>

      {readOnly && (
        <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
          当前角色或账号不允许修改数据权限。
        </div>
      )}

      {dataScopeModules.map((module) => {
        const scope = scopes.find(
          (item) => item.module === module.module
        );

        if (!scope) return null;

        return (
          <div
            key={module.module}
            className="space-y-4 rounded-lg border p-4"
          >
            <h4 className="font-medium">{module.label}</h4>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  查看范围
                </label>

                <Select
                  value={scope.view_scope}
                  disabled={readOnly || saving}
                  onValueChange={(value) =>
                    updateScope(
                      module.module,
                      "view_scope",
                      value as DataScope
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    {dataScopeOptions.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">
                  修改范围
                </label>

                <Select
                  value={scope.edit_scope}
                  disabled={readOnly || saving}
                  onValueChange={(value) =>
                    updateScope(
                      module.module,
                      "edit_scope",
                      value as DataScope
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    {dataScopeOptions.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        disabled={
                          option.value === "all" &&
                          scope.view_scope !== "all"
                        }
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        );
      })}

      <div className="flex justify-end">
        <Button
          disabled={readOnly || saving || !hasChanged}
          onClick={() => void handleSave()}
        >
          {saving ? "正在保存..." : "保存数据权限"}
        </Button>
      </div>
    </section>
  );
}
