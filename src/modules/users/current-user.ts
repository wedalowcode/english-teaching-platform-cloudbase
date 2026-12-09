import { rdb } from "@/lib/cloudbase";

import type { AppSessionResult, BusinessUser } from "./types";

type AppSessionRow = {
  result: AppSessionResult["result"];
  user?: BusinessUser;
  permission_codes?: string[];
  has_role?: boolean;
};

// 当前登录用户视角：同步业务账号，并带回权限码和有效角色
export async function getAppSession(): Promise<AppSessionResult> {
  const db = rdb();

  const { data, error } = await db.rpc<AppSessionRow>(
    "rpc_get_app_session"
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return { result: "unauthorized" };
  }

  if (data.result !== "matched" || !data.user) {
    return {
      result: data.result as Exclude<
        AppSessionResult["result"],
        "matched"
      >,
    };
  }

  return {
    result: "matched",
    user: data.user,
    permissionCodes: data.permission_codes ?? [],
    hasRole: data.has_role === true,
  };
}
