import { cloudbase } from "@/lib/cloudbase";

import {
  passwordSchema,
  userFormSchema,
  userIdSchema,
  userListQuerySchema,
  userUpdateSchema,
  type UserFormValues,
  type UserUpdateValues,
} from "./schema";

import type {
  AdminUserActionResult,
  UserDetail,
  UserListItem,
  UserListParams,
  UserListResult,
  UserStatusAction,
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

/**
 * 根据 ID 查询用户详情
 */
export async function getUserById(
  id: string
): Promise<UserDetail | null> {
  // 地址栏里的 ID 不可信，不合法就当作用户不存在
  if (!userIdSchema.safeParse(id).success) {
    return null;
  }

  const db = cloudbase.rdb();

  const { data, error } = await db
    .from("users")
    .select("id, name, email, phone")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as UserDetail | null;
}

/**
 * 更新用户资料
 */
export async function updateUser(
  id: string,
  rawData: UserUpdateValues
): Promise<void> {
  if (!userIdSchema.safeParse(id).success) {
    throw new Error("用户 ID 不合法");
  }

  // 在 Service 层再次校验
  const data = userUpdateSchema.parse(rawData);

  // 空字符串转换为 null
  const phone = data.phone || null;

  const db = cloudbase.rdb();

  const { error } = await db
    .from("users")
    .update({
      name: data.name,
      phone,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  // RLS 下没有权限的更新不会报错，只是更新了 0 行
  // 所以读回记录，确认更新确实生效
  const saved = await getUserById(id);

  if (
    !saved ||
    saved.name !== data.name ||
    saved.phone !== phone
  ) {
    throw new Error("用户不存在或无权修改");
  }
}


// 调用管理员操作云函数
async function callAdminUser(data: {
  action: UserStatusAction | "reset_password";
  userId: string;
  password?: string;
}): Promise<AdminUserActionResult> {
  const response = await cloudbase.callFunction({
    name: "adminUser",
    data,
  });

  const result = response.result as
    | AdminUserActionResult
    | undefined;

  if (!result?.success) {
    throw new Error(result?.message || "操作失败");
  }

  return result;
}

/**
 * 启用或禁用用户
 */
export async function changeUserStatus(
  id: string,
  action: UserStatusAction
): Promise<AdminUserActionResult> {
  const userId = userIdSchema.parse(id);

  return callAdminUser({ action, userId });
}

/**
 * 管理员重置用户密码
 */
export async function resetUserPassword(
  id: string,
  password: string
): Promise<AdminUserActionResult> {
  const userId = userIdSchema.parse(id);

  // Service 层再次校验密码
  const parsed = passwordSchema.safeParse(password);

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "密码不符合规则"
    );
  }

  return callAdminUser({
    action: "reset_password",
    userId,
    password: parsed.data,
  });
}