import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type PropsWithChildren,
} from "react";

import { useBusinessUser } from "@/contexts/BusinessUserContext";

import type { PermissionCode } from "@/modules/permissions/constants";

type PermissionContextType = {
  permissionCodes: PermissionCode[];

  loading: boolean;

  error: string | null;

  hasRole: boolean;

  can: (code: PermissionCode) => boolean;

  refresh: () => Promise<void>;
};

const PermissionContext = createContext<PermissionContextType | null>(null);

export function PermissionProvider({ children }: PropsWithChildren) {
  // 权限码和业务账号由同一次 RPC 返回，这里只做类型收窄和查询封装
  const {
    permissionCodes: rawPermissionCodes,
    hasRole,
    loading,
    error,
    refresh,
  } = useBusinessUser();

  const permissionCodes = useMemo(
    () => rawPermissionCodes as PermissionCode[],
    [rawPermissionCodes],
  );

  // 权限码数量会随业务模块增加，用 Set 判断比数组 includes 更稳定
  const permissionSet = useMemo(
    () => new Set(permissionCodes),
    [permissionCodes],
  );

  const can = useCallback(
    (code: PermissionCode) => permissionSet.has(code),
    [permissionSet],
  );

  const value = useMemo(
    () => ({
      permissionCodes,
      loading,
      error,
      hasRole,
      can,
      refresh,
    }),
    [permissionCodes, loading, error, hasRole, can, refresh],
  );

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
}

// Provider 与配套 hook 放在同一个文件
// eslint-disable-next-line react-refresh/only-export-components
export function usePermissions() {
  const context = useContext(PermissionContext);

  if (!context) {
    throw new Error("usePermissions 必须在 PermissionProvider 内部使用");
  }

  return context;
}
