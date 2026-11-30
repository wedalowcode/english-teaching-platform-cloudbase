import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { auth } from "@/lib/auth";

export type AuthUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);

  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const { data, error } = await auth.getSession();

    if (error) {
      throw new Error(error.message);
    }

    const currentUser = data.session?.user;

    if (currentUser) {
      setUser({
        id: currentUser.id,
        email: currentUser.email,
        user_metadata:
          currentUser.user_metadata as
            | Record<string, unknown>
            | undefined,
      });
    } else {
      setUser(null);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const { data } = auth.onAuthStateChange(
      (_event, session, info) => {
        if (info?.error) {
          console.error(
            "认证状态监听失败:",
            info.error.message
          );
        }

        if (session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email,
            user_metadata:
              session.user.user_metadata as
                | Record<string, unknown>
                | undefined,
          });
        } else {
          setUser(null);
        }

        setLoading(false);
      }
    );

    // CloudBase v3 的 onAuthStateChange 不会主动推送初始状态，
    // 需要自己主动读一次会话，否则 loading 永远是 true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 异步读取会话后同步外部登录态
    void refreshSession().catch((error: unknown) => {
      console.error("获取登录状态失败:", error);

      setLoading(false);
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshSession]);

  async function signOut() {
    const { error } = await auth.signOut();

    if (error) {
      throw new Error(error.message);
    }

    setUser(null);
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      refreshSession,
      signOut,
    }),
    [user, loading, refreshSession]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// Provider 与配套 hook 天然同文件，改动时整页刷新即可
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth 必须在 AuthProvider 内部使用"
    );
  }

  return context;
}