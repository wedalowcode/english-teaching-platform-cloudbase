import { cloudbase } from "@/lib/cloudbase";

import {
  userFormSchema,
  userListQuerySchema,
  type UserFormValues,
} from "./schema";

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

/**
 * 邮箱已存在错误
 * 页面可以通过这个错误类型，把提示直接显示在邮箱字段下方
 */
export class UserEmailExistsError extends Error {
  constructor() {
    super("该邮箱已经存在，请勿重复添加");

    this.name = "UserEmailExistsError";
  }
}

// 判断是否是唯一约束冲突
function isUniqueViolation(error: {
  message: string;
  code?: unknown;
}) {
  return (
    String(error.code) === "23505" ||
    /duplicate key|unique/i.test(error.message)
  );
}

/**
 * 新增业务用户
 */
export async function createUser(
  rawData: UserFormValues
): Promise<void> {
  // 在 Service 层再次校验数据
  const data = userFormSchema.parse(rawData);

  const db = cloudbase.rdb();

  const { error } = await db
    .from("users")
    .insert({
      name: data.name,
      email: data.email,
      // 空字符串转换为 null
      phone: data.phone || null,
    });

  if (error) {
    if (isUniqueViolation(error)) {
      throw new UserEmailExistsError();
    }

    throw new Error(error.message);
  }
}