import type { ReactNode } from "react";

import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";

import PageMessage from "@/components/common/PageMessage";

import { usePermissions } from "@/contexts/PermissionContext";

import type { PermissionCode } from "@/modules/permissions/constants";

type RequirePermissionProps = {
  code: PermissionCode | readonly PermissionCode[];
  children: ReactNode;
};

export default function RequirePermission({
  code,
  children,
}: RequirePermissionProps) {
  const navigate = useNavigate();

  const {
    can,
    loading,
    error,
    refresh,
  } = usePermissions();

  const requiredCodes = Array.isArray(code)
    ? code
    : [code];

  if (loading) {
    return (
      <div className="p-8 text-sm text-muted-foreground">
        正在检查访问权限...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3 p-8">
        <p className="text-sm text-destructive">
          权限信息加载失败，请重试。
        </p>

        <Button
          variant="outline"
          onClick={() => void refresh()}
        >
          重新加载权限
        </Button>
      </div>
    );
  }

  const allowed = requiredCodes.every(can);

  if (!allowed) {
    return (
      <PageMessage
        destructive
        message="当前账号没有访问此页面的权限，请联系管理员申请授权。"
        backText="返回工作台"
        onBack={() => navigate("/admin")}
      />
    );
  }

  return children;
}
