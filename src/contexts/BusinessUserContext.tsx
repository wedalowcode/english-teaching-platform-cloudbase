import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";

import { useAuth } from "@/contexts/AuthContext";

import {
  syncMyBusinessUser,
  type BusinessUser,
  type BusinessUserSyncResult,
} from "@/lib/business-user";

type BusinessUserContextType = {
  businessUser: BusinessUser | null;
  result: BusinessUserSyncResult["result"] | null;
  loading: boolean;
  error: string | null;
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
    useState<BusinessUserSyncResult["result"] | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadBusinessUser() {
      if (authLoading) {
        return;
      }

      if (!userId) {
        setBusinessUser(null);
        setResult(null);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const data = await syncMyBusinessUser();

        if (cancelled) return;

        setResult(data.result);

        if (data.result === "matched") {
          setBusinessUser(data.user);
        } else {
          setBusinessUser(null);
        }
      } catch (err) {
        if (cancelled) return;

        setBusinessUser(null);

        setError(
          err instanceof Error
            ? err.message
            : "业务账号检查失败"
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadBusinessUser();

    return () => {
      cancelled = true;
    };
  }, [userId, authLoading]);

  return (
    <BusinessUserContext.Provider
      value={{
        businessUser,
        result,
        loading,
        error,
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