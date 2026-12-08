import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { useBusinessUser } from "@/contexts/BusinessUserContext";

import {
  getMyPermissionCodes,
  hasActiveRole,
} from "@/modules/permissions/service";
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
  const { businessUser, result, loading: businessLoading } = useBusinessUser();

  const businessUserId = businessUser?.id ?? null;

  const [permissionCodes, setPermissionCodes] = useState<PermissionCode[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [hasRole, setHasRole] = useState(false);

  const refresh = useCallback(async () => {
    if (businessLoading) {
      return;
    }

    if (!businessUserId || result !== "matched") {
      setPermissionCodes([]);
      setHasRole(false);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [codes, roleExists] = await Promise.all([
        getMyPermissionCodes(),
        hasActiveRole(),
      ]);

      setPermissionCodes(Array.from(new Set(codes)));
      setHasRole(roleExists);
    } catch (err) {
      setPermissionCodes([]);
      setHasRole(false);

      setError(err instanceof Error ? err.message : "权限信息加载失败");
    } finally {
      setLoading(false);
    }
  }, [businessLoading, businessUserId, result]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 首次加载需要先进入 loading 状态
    void refresh();
  }, [refresh]);

  const can = useCallback(
    (code: PermissionCode) => permissionCodes.includes(code),
    [permissionCodes],
  );

  const value = useMemo(
    () => ({
      permissionCodes,
      loading: businessLoading || loading,
      error,
      hasRole,
      can,
      refresh,
    }),
    [permissionCodes, businessLoading, loading, error, hasRole, can, refresh],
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
