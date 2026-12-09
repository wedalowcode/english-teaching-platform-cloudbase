import { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";

import { Search, X } from "lucide-react";

import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Checkbox } from "@/components/ui/checkbox";

import { Input } from "@/components/ui/input";

import { Skeleton } from "@/components/ui/skeleton";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import {
  getUserRoleAssignmentData,
  saveUserRoles,
} from "@/modules/roles/service";

import type {
  UserRoleAssignmentData,
  UserRoleOption,
} from "@/modules/roles/types";

type AssignUserRolesSheetProps = {
  open: boolean;
  userId: string;
  userName: string;
  onOpenChange: (open: boolean) => void;
  // 保存成功后通知列表刷新
  onSuccess: () => void;
};

export default function AssignUserRolesSheet({
  open,
  userId,
  userName,
  onOpenChange,
  onSuccess,
}: AssignUserRolesSheetProps) {
  const [saving, setSaving] = useState(false);

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        // 提交期间不允许关闭抽屉
        if (!saving) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>分配角色</SheetTitle>

          <SheetDescription>
            为用户 {userName} 分配系统角色。
          </SheetDescription>
        </SheetHeader>

        {/* 每次打开都重新加载，避免保留上一次的数据 */}
        {open && (
          <AssignUserRolesPanel
            userId={userId}
            saving={saving}
            onSavingChange={setSaving}
            onSaved={() => {
              onSuccess();
              onOpenChange(false);
            }}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function AssignUserRolesPanel({
  userId,
  saving,
  onSavingChange,
  onSaved,
  onCancel,
}: {
  userId: string;
  saving: boolean;
  onSavingChange: (saving: boolean) => void;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [data, setData] =
    useState<UserRoleAssignmentData | null>(null);

  const [selectedRoleIds, setSelectedRoleIds] = useState<
    string[]
  >([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    let cancelled = false;

    void getUserRoleAssignmentData(userId)
      .then((result) => {
        if (cancelled) return;

        setData(result);
        setSelectedRoleIds(result.selectedRoleIds);
      })
      .catch((err: unknown) => {
        if (cancelled) return;

        setError(
          err instanceof Error
            ? err.message
            : "角色数据加载失败"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const selectedSet = useMemo(
    () => new Set(selectedRoleIds),
    [selectedRoleIds]
  );

  const filteredRoles = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();

    const roles = data?.roles ?? [];

    return roles.filter((role) => {
      if (!normalized) return true;

      return [role.name, role.code].some((value) =>
        value.toLowerCase().includes(normalized)
      );
    });
  }, [data, keyword]);

  const activeRoles = filteredRoles.filter(
    (role) => role.status === "active"
  );

  const disabledRoles = filteredRoles.filter(
    (role) => role.status === "disabled"
  );

  function handleToggleRole(
    role: UserRoleOption,
    checked: boolean
  ) {
    // 停用角色不能重新授权，但已授权的仍允许取消
    if (checked && role.status !== "active") {
      return;
    }

    setSelectedRoleIds((previous) => {
      if (checked) {
        return previous.includes(role.id)
          ? previous
          : [...previous, role.id];
      }

      return previous.filter((id) => id !== role.id);
    });
  }

  async function handleSave() {
    if (!data) return;

    onSavingChange(true);

    try {
      await saveUserRoles(userId, selectedRoleIds);

      toast.success("角色分配成功");

      onSaved();
    } catch (err) {
      // 保存失败保留当前勾选状态，便于继续调整
      toast.error(
        err instanceof Error
          ? err.message
          : "角色分配失败"
      );
    } finally {
      onSavingChange(false);
    }
  }

  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto px-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            角色列表
          </span>

          <span className="text-muted-foreground">
            已选择 {selectedRoleIds.length} 个
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            value={keyword}
            onChange={(event) =>
              setKeyword(event.target.value)
            }
            placeholder="搜索角色名称或编码"
            className="pr-9 pl-9"
          />

          {keyword.trim() !== "" && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="清空搜索"
              onClick={() => setKeyword("")}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : filteredRoles.length === 0 ? (
          <Card className="py-10 text-center text-sm text-muted-foreground">
            没有符合条件的角色
          </Card>
        ) : (
          <div className="space-y-3">
            {activeRoles.length > 0 && (
              <Card size="sm" className="gap-0">
                <CardHeader className="border-b bg-muted/40 px-4 py-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    角色列表
                  </CardTitle>
                </CardHeader>

                <CardContent className="divide-y p-0">
                  {activeRoles.map((role) => (
                    <RoleRow
                      key={role.id}
                      role={role}
                      checked={selectedSet.has(role.id)}
                      saving={saving}
                      onToggle={handleToggleRole}
                    />
                  ))}
                </CardContent>
              </Card>
            )}

            {disabledRoles.length > 0 && (
              <Card size="sm" className="gap-0">
                <CardHeader className="border-b bg-muted/40 px-4 py-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    历史停用角色
                  </CardTitle>
                </CardHeader>

                <CardContent className="divide-y p-0">
                  {disabledRoles.map((role) => (
                    <RoleRow
                      key={role.id}
                      role={role}
                      checked={selectedSet.has(role.id)}
                      saving={saving}
                      onToggle={handleToggleRole}
                    />
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      <SheetFooter className="border-t">
        <p className="text-xs text-muted-foreground">
          保存后立即更新用户角色关系。
        </p>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={saving}
            onClick={onCancel}
          >
            取消
          </Button>

          <Button
            disabled={loading || saving || !data}
            onClick={() => void handleSave()}
          >
            {saving ? "正在保存..." : "保存"}
          </Button>
        </div>
      </SheetFooter>
    </>
  );
}

function RoleRow({
  role,
  checked,
  saving,
  onToggle,
}: {
  role: UserRoleOption;
  checked: boolean;
  saving: boolean;
  onToggle: (role: UserRoleOption, checked: boolean) => void;
}) {
  const disabled =
    saving || (role.status !== "active" && !checked);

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
          onToggle(role, value === true)
        }
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">
            {role.name}
          </span>

          {role.is_system && (
            <Badge variant="secondary">内置</Badge>
          )}

          {role.status === "disabled" && (
            <Badge variant="outline">已停用</Badge>
          )}
        </div>

        <div className="mt-1 text-xs text-muted-foreground">
          {role.code}
        </div>

        {role.description && (
          <p className="mt-1 text-xs text-muted-foreground">
            {role.description}
          </p>
        )}
      </div>
    </label>
  );
}
