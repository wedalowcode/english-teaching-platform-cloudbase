import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import { useAuth } from "@/contexts/AuthContext";

import { getAppSession } from "@/modules/users/current-user";

import type {
  AppSessionResult,
  BusinessUser,
} from "@/modules/users/types";

type BusinessUserContextType = {
  businessUser: BusinessUser | null;
  result: AppSessionResult["result"] | null;
  // 与业务账号一起返回的权限信息，避免登录后再发起两次 RPC
  permissionCodes: string[];
  hasRole: boolean;
  loading: boolean;
  error: string | null;
  // 重新同步业务账号和权限，权限或账号信息变化后可以主动刷新
  refresh: () => Promise<void>;
};

const BusinessUserContext =
  createContext<BusinessUserContextType | null>(null);

export function BusinessUserProvider({
  children,
}: PropsWithChildren) {
  const { user, loading: authLoading } = useAuth();

  // 只依赖用户 ID，而不是整个 user 对象
  const userId = user?.id ?? null;

  const [businessUser, setBusinessUser] =
    useState<BusinessUser | null>(null);

  const [result, setResult] =
    useState<AppSessionResult["result"] | null>(null);

  const [permissionCodes, setPermissionCodes] = useState<
    string[]
  >([]);

  const [hasRole, setHasRole] = useState(false);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  // 只接受最后一次请求的结果，避免连续刷新时旧结果覆盖新结果
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    if (authLoading) {
      return;
    }

    const requestId = ++requestRef.current;

    if (!userId) {
      setBusinessUser(null);
      setResult(null);
      setPermissionCodes([]);
      setHasRole(false);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getAppSession();

      if (requestId !== requestRef.current) return;

      setResult(data.result);

      if (data.result === "matched") {
        setBusinessUser(data.user);
        setPermissionCodes(data.permissionCodes);
        setHasRole(data.hasRole);
      } else {
        setBusinessUser(null);
        setPermissionCodes([]);
        setHasRole(false);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;

      setBusinessUser(null);
      setPermissionCodes([]);
      setHasRole(false);

      setError(
        err instanceof Error
          ? err.message
          : "业务账号检查失败"
      );
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [userId, authLoading]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 首次加载需要先进入 loading 状态
    void refresh();
  }, [refresh]);

  return (
    <BusinessUserContext.Provider
      value={{
        businessUser,
        result,
        permissionCodes,
        hasRole,
        loading,
        error,
        refresh,
      }}
    >
      {children}
    </BusinessUserContext.Provider>
  );
}

// Provider 与配套 hook 天然同文件，改动时整页刷新即可
// eslint-disable-next-line react-refresh/only-export-components
export function useBusinessUser() {
  const context = useContext(BusinessUserContext);

  if (!context) {
    throw new Error(
      "useBusinessUser 必须在 BusinessUserProvider 内使用"
    );
  }

  return context;
}