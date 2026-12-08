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
} from "@/modules/permissions/service";

type PermissionContextType = {
  permissionCodes: string[];
  loading: boolean;
  error: string | null;
  can: (code: string) => boolean;
  refresh: () => Promise<void>;
};

const PermissionContext =
  createContext<PermissionContextType | null>(null);

export function PermissionProvider({
  children,
}: PropsWithChildren) {
  const {
    businessUser,
    result,
    loading: businessLoading,
  } = useBusinessUser();

  const businessUserId = businessUser?.id ?? null;

  const [permissionCodes, setPermissionCodes] =
    useState<string[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!businessUserId || result !== "matched") {
      setPermissionCodes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const codes = await getMyPermissionCodes();

      setPermissionCodes(Array.from(new Set(codes)));
    } catch (err) {
      setPermissionCodes([]);

      setError(
        err instanceof Error
          ? err.message
          : "权限信息加载失败"
      );

      throw err;
    } finally {
      setLoading(false);
    }
  }, [businessUserId, result]);

  useEffect(() => {
    let cancelled = false;

    async function loadPermissions() {
      if (businessLoading) {
        return;
      }

      if (!businessUserId || result !== "matched") {
        setPermissionCodes([]);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const codes = await getMyPermissionCodes();

        if (cancelled) return;

        setPermissionCodes(Array.from(new Set(codes)));
      } catch (err) {
        if (cancelled) return;

        setPermissionCodes([]);

        setError(
          err instanceof Error
            ? err.message
            : "权限信息加载失败"
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [businessLoading, businessUserId, result]);

  const can = useCallback(
    (code: string) => permissionCodes.includes(code),
    [permissionCodes]
  );

  const value = useMemo(
    () => ({
      permissionCodes,
      loading: businessLoading || loading,
      error,
      can,
      refresh,
    }),
    [
      permissionCodes,
      businessLoading,
      loading,
      error,
      can,
      refresh,
    ]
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
    throw new Error(
      "usePermissions 必须在 PermissionProvider 内部使用"
    );
  }

  return context;
}