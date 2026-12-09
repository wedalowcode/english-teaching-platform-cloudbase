import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import { Save } from "lucide-react";

import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
} from "@/components/ui/card";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Skeleton } from "@/components/ui/skeleton";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { usePermissions } from "@/contexts/PermissionContext";

import StickyActionBar from "@/components/common/StickyActionBar";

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
    label: "不可访问",
  },
  {
    value: "own",
    label: "仅本人相关",
  },
  {
    value: "all",
    label: "全部",
  },
];

type Props = {
  roleId: string;
  roleCode: string;
  onDirtyChange: (dirty: boolean) => void;
};

export default function RoleDataScopesContent({
  roleId,
  roleCode,
  onDirtyChange,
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
            : "数据范围加载失败";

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

  // 把未保存状态同步给页面，参与统一的离开保护
  useEffect(() => {
    onDirtyChange(hasChanged);
  }, [hasChanged, onDirtyChange]);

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
          ((value === "all" && next.view_scope !== "all") ||
            (value === "own" && next.view_scope === "none"))
        ) {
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

      toast.success("数据范围保存成功");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "数据范围保存失败"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error && scopes.length === 0) {
    return (
      <Card className="items-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {error}
        </p>

        <Button
          variant="outline"
          size="sm"
          onClick={() => window.location.reload()}
        >
          重新加载
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        配置当前角色在各业务模块中的可查看与可修改数据范围。
      </p>

      {readOnly && (
        <Alert>
          <AlertDescription>
            当前角色或账号不允许修改数据范围。
          </AlertDescription>
        </Alert>
      )}

      <Card size="sm" className="gap-0 p-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">模块</TableHead>
                <TableHead>查看范围</TableHead>
                <TableHead>修改范围</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {dataScopeModules.map((module) => {
                const scope = scopes.find(
                  (item) => item.module === module.module
                );

                if (!scope) return null;

                return (
                  <TableRow key={module.module}>
                    <TableCell className="pl-4">
                      <div className="font-medium">
                        {module.label}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        {module.module}
                      </div>
                    </TableCell>

                    <TableCell>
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
                        <SelectTrigger
                          size="sm"
                          className="w-40"
                        >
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
                    </TableCell>

                    <TableCell>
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
                        <SelectTrigger
                          size="sm"
                          className="w-40"
                        >
                          <SelectValue />
                        </SelectTrigger>

                        <SelectContent>
                          {dataScopeOptions.map((option) => (
                            <SelectItem
                              key={option.value}
                              value={option.value}
                              disabled={
                                (option.value === "all" &&
                                  scope.view_scope !== "all") ||
                                (option.value === "own" &&
                                  scope.view_scope === "none")
                              }
                            >
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                </TableRow>
              );
            })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        修改范围不能超过查看范围；查看范围为「不可访问」时不能配置修改范围。
      </p>

      <StickyActionBar>
        <div className="text-sm">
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

        <Button
          disabled={readOnly || saving || !hasChanged}
          onClick={() => void handleSave()}
        >
          <Save />
          {saving ? "正在保存..." : "保存数据范围"}
        </Button>
      </StickyActionBar>
    </div>
  );
}
