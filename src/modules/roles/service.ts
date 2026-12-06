import { cloudbase } from "@/lib/cloudbase";

import { isUniqueViolation } from "@/lib/db-utils";

import {
  roleFormSchema,
  roleIdSchema,
  roleListQuerySchema,
  roleUpdateSchema,
  type RoleFormValues,
  type RoleUpdateValues,
} from "./schema";

import type {
  RoleDetail,
  RoleListItem,
  RoleListParams,
  RoleListResult,
  RoleStatus,
} from "./types";

// 查询角色列表
export async function getRoleList(
  rawParams: RoleListParams
): Promise<RoleListResult> {
  const params = roleListQuerySchema.parse(rawParams);

  const db = cloudbase.rdb();

  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = db
    .from("roles")
    .select(
      "id, code, name, description, status, is_system, created_at",
      { count: "exact" }
    );

  if (params.keyword) {
    query = query.or(
      `name.ilike.%${params.keyword}%,` +
        `code.ilike.%${params.keyword}%`
    );
  }

  if (params.status !== "all") {
    query = query.eq("status", params.status);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  return {
    items: (data ?? []) as RoleListItem[],
    total: count ?? 0,
  };
}

// 判断是哪个字段重复，依据是唯一索引的名字
function getDuplicateField(error: {
  message: string;
}): "code" | "name" | null {
  if (error.message.includes("roles_code_uq")) {
    return "code";
  }

  if (error.message.includes("roles_name_normalized_uq")) {
    return "name";
  }

  return null;
}

// 角色编码或名称重复
// 带上重复的字段，页面可以把错误显示在对应的输入框下面
export class RoleExistsError extends Error {
  field: "code" | "name" | null;

  constructor(field: "code" | "name" | null) {
    super(
      field === "code"
        ? "该角色编码已经存在"
        : field === "name"
          ? "该角色名称已经存在"
          : "角色编码或名称已经存在"
    );

    this.name = "RoleExistsError";

    this.field = field;
  }
}

// 内置角色受到保护
export class SystemRoleProtectedError extends Error {
  constructor() {
    super("内置角色不能停用或删除，编码也不能修改");

    this.name = "SystemRoleProtectedError";
  }
}

// 数据库触发器拒绝对内置角色的修改时，转换成业务错误
function throwIfProtected(error: { message: string }) {
  if (error.message.includes("SYSTEM_ROLE_PROTECTED")) {
    throw new SystemRoleProtectedError();
  }
}

// 新增角色
export async function createRole(
  rawData: RoleFormValues
): Promise<void> {
  const data = roleFormSchema.parse(rawData);

  const db = cloudbase.rdb();

  const { error } = await db.from("roles").insert({
    code: data.code,
    name: data.name,
    description: data.description || null,
  });

  if (error) {
    if (isUniqueViolation(error)) {
      throw new RoleExistsError(getDuplicateField(error));
    }

    throw new Error(error.message);
  }
}

// 根据 ID 查询角色
export async function getRoleById(
  id: string
): Promise<RoleDetail | null> {
  // 地址栏里的 ID 不可信，不合法就当作角色不存在
  if (!roleIdSchema.safeParse(id).success) {
    return null;
  }

  const db = cloudbase.rdb();

  const { data, error } = await db
    .from("roles")
    .select("id, code, name, description")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as RoleDetail | null;
}

// 更新角色名称和描述
export async function updateRole(
  id: string,
  rawData: RoleUpdateValues
): Promise<void> {
  const roleId = roleIdSchema.parse(id);

  const data = roleUpdateSchema.parse(rawData);

  const description = data.description || null;

  const db = cloudbase.rdb();

  const { error } = await db
    .from("roles")
    .update({
      name: data.name,
      description,
    })
    .eq("id", roleId);

  if (error) {
    // 更新时只可能是名称重复
    if (isUniqueViolation(error)) {
      throw new RoleExistsError("name");
    }

    throw new Error(error.message);
  }

  // RLS 下没有权限的更新不会报错，只是更新了 0 行
  // 读回记录，确认更新确实生效
  const saved = await getRoleById(roleId);

  if (
    !saved ||
    saved.name !== data.name ||
    saved.description !== description
  ) {
    throw new Error("角色不存在或无权修改");
  }
}

// 启用或停用角色
export async function changeRoleStatus(
  id: string,
  status: RoleStatus
): Promise<void> {
  const roleId = roleIdSchema.parse(id);

  const db = cloudbase.rdb();

  const { error } = await db
    .from("roles")
    .update({ status })
    .eq("id", roleId);

  if (error) {
    throwIfProtected(error);

    throw new Error(error.message);
  }

  // 读回记录，确认目标状态已经保存
  const { data, error: queryError } = await db
    .from("roles")
    .select("id, status")
    .eq("id", roleId)
    .maybeSingle();

  if (queryError) {
    throw new Error(queryError.message);
  }

  if (!data || data.status !== status) {
    throw new Error("角色不存在或无权修改");
  }
}