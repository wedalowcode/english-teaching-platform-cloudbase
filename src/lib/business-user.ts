import { cloudbase } from "@/lib/cloudbase";

import { type RdbRpcClient } from "@/lib/db-utils";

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