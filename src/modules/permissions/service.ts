import { cloudbase } from "@/lib/cloudbase";
import { type RdbRpcClient } from "@/lib/db-utils";

export async function getMyPermissionCodes(): Promise<string[]> {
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

  return rows.map((item) => item.permission_code);
}