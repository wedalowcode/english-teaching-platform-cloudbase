import { cloudbase } from "@/lib/cloudbase";

export const BUSINESS_USER_STATUS = {
  PENDING: "pending",
  ACTIVE: "active",
  DISABLED: "disabled",
} as const;

export type BusinessUserStatus =
  (typeof BUSINESS_USER_STATUS)[keyof typeof BUSINESS_USER_STATUS];

export type BusinessUser = {
  id: string;
  name: string;
  email: string;
  status: BusinessUserStatus;
  is_admin: boolean;
};

export type BusinessUserSyncResult =
  | {
      result: "matched";
      user: BusinessUser;
    }
  | {
      result:
        | "not_found"
        | "account_conflict"
        | "email_not_verified"
        | "unauthorized";
      user?: never;
    };

// cloudbase.rdb() 的类型被声明成了 MySQL 客户端（IMySqlClient），
// 但运行时返回的其实是 PG 客户端（PostgrestClient，支持 rpc），
// 这里按运行时实际的接口收窄
type RdbRpcClient = {
  rpc: <T>(
    fn: string,
    args?: Record<string, unknown>
  ) => Promise<{
    data: T | null;
    error: { message: string } | null;
  }>;
};

export async function syncMyBusinessUser() {
  const db = cloudbase.rdb() as unknown as RdbRpcClient;

  const { data, error } = await db.rpc<BusinessUserSyncResult>(
    "rpc_sync_my_business_user"
  );

  if (error) {
    throw new Error(error.message);
  }

  return data as BusinessUserSyncResult;
}