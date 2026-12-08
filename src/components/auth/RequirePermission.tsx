import type { ReactNode } from "react";

import { Navigate } from "react-router";

import { usePermissions } from "@/contexts/PermissionContext";

type RequirePermissionProps = {
  code: string;
  children: ReactNode;
};

export default function RequirePermission({
  code,
  children,
}: RequirePermissionProps) {
  const {
    can,
    loading,
    error,
  } = usePermissions();

  if (loading) {
    return (
      <div className="p-8 text-sm text-muted-foreground">
        正在检查访问权限...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-sm text-destructive">
        权限信息加载失败，请刷新页面后重试。
      </div>
    );
  }

  if (!can(code)) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}