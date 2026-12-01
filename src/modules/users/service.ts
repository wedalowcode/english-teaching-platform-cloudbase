import { cloudbase } from "@/lib/cloudbase";

import { userListQuerySchema } from "./schema";

import type {
  UserListItem,
  UserListParams,
  UserListResult,
} from "./types";

export async function getUserList(
  rawParams: UserListParams
): Promise<UserListResult> {
  // 经过 Zod 校验、清洗，并补全默认值
  const params = userListQuerySchema.parse(rawParams);

  const db = cloudbase.rdb();

  // range 的起止位置从 0 开始，并且包含边界
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = db
    .from("users")
    .select(
      "id, name, email, phone, status, created_at",
      { count: "exact" }
    );

  if (params.keyword) {
    query = query.or(
      `name.ilike.%${params.keyword}%,` +
        `email.ilike.%${params.keyword}%,` +
        `phone.ilike.%${params.keyword}%`
    );
  }

  if (params.status !== "all") {
    query = query.eq("status", params.status);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  return {
    items: (data ?? []) as UserListItem[],
    total: count ?? 0,
  };
}