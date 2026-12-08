import { cloudbase } from "@/lib/cloudbase";
import { type RdbRpcClient } from "@/lib/db-utils";
import type { PermissionCode } from "./constants";

export async function getMyPermissionCodes(): Promise<
  PermissionCode[]
> {
  const db = cloudbase.rdb() as unknown as RdbRpcClient;

  const { data, error } = await db.rpc(
    "get_my_permission_codes"
  );

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as {
    permission_code: string;
  }[];

  // 数据库中的权限编码由种子迁移维护
  // 与 PermissionCode 的一致性由自检脚本保证
  return rows.map(
    (item) => item.permission_code as PermissionCode
  );
}

export async function hasActiveRole(): Promise<boolean> {
  const db = cloudbase.rdb() as unknown as RdbRpcClient;

  const { data, error } = await db.rpc(
    "has_active_role"
  );

  if (error) {
    throw new Error(error.message);
  }

  return data === true;
}