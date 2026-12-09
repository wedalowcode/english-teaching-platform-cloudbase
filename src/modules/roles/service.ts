import { rdb } from "@/lib/cloudbase";

import {
  assertRemoved,
  assertUpdated,
  buildIlikeOr,
  isUniqueViolation,
} from "@/lib/db-utils";

import { AppError, mapDatabaseError } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation";
import {
  roleFormSchema,
  roleIdSchema,
  roleListQuerySchema,
  roleMemberCandidateQuerySchema,
  roleUpdateSchema,
  addRoleMembersSchema,
  roleDataScopesSchema,
  type RoleFormValues,
  type RoleUpdateValues,
} from "./schema";

import type {
  RoleDetail,
  RoleListItem,
  RoleListParams,
  RoleListResult,
  RoleStatus,
  RoleMemberCandidate,
  RoleMemberCandidateParams,
  RoleMemberItem,
  RoleMemberListParams,
  RoleSummary,
  PermissionItem,
  RolePermissionPageData,
  UserRoleAssignmentData,
  UserRoleOption,
  RoleDataScope,
  RoleDataScopeInput,
} from "./types";

// 查询角色列表
export async function getRoleList(
  rawParams: RoleListParams,
): Promise<RoleListResult> {
  const params = roleListQuerySchema.parse(rawParams);

  const db = rdb();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = db
    .from("roles")
    .select("id, code, name, description, status, is_system, created_at", {
      count: "exact",
    });

  const search = buildIlikeOr(params.keyword, [
    "name",
    "code",
  ]);

  if (search) {
    query = query.or(search);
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
function getDuplicateField(error: { message: string }): "code" | "name" | null {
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
export class RoleExistsError extends AppError {
  field: "code" | "name" | null;

  constructor(field: "code" | "name" | null) {
    super(
      field === "code"
        ? "ROLE_CODE_EXISTS"
        : field === "name"
          ? "ROLE_NAME_EXISTS"
          : "ROLE_EXISTS",
      field === "code"
        ? "该角色编码已经存在"
        : field === "name"
          ? "该角色名称已经存在"
          : "角色编码或名称已经存在",
    );

    this.name = "RoleExistsError";

    this.field = field;
  }
}

// 内置角色受到保护
export class SystemRoleProtectedError extends AppError {
  constructor() {
    super(
      "SYSTEM_ROLE_PROTECTED",
      "内置角色不能停用或删除，编码也不能修改",
    );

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
export async function createRole(rawData: RoleFormValues): Promise<void> {
  const data = roleFormSchema.parse(rawData);

  const db = rdb();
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
export async function getRoleById(id: string): Promise<RoleDetail | null> {
  // 地址栏里的 ID 不可信，不合法就当作角色不存在
  if (!roleIdSchema.safeParse(id).success) {
    return null;
  }

  const db = rdb();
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
  rawData: RoleUpdateValues,
): Promise<void> {
  const roleId = roleIdSchema.parse(id);

  const data = roleUpdateSchema.parse(rawData);

  const description = data.description || null;

  const db = rdb();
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
  await assertUpdated(
    () => getRoleById(roleId),
    (saved) =>
      saved.name === data.name &&
      saved.description === description,
    "角色不存在或无权修改"
  );
}

// 启用或停用角色
export async function changeRoleStatus(
  id: string,
  status: RoleStatus,
): Promise<void> {
  const roleId = roleIdSchema.parse(id);

  const db = rdb();
  const { error } = await db.from("roles").update({ status }).eq("id", roleId);

  if (error) {
    throwIfProtected(error);

    throw new Error(error.message);
  }

  // 读回记录，确认目标状态已经保存
  await assertUpdated(
    async () => {
      const { data, error: queryError } = await db
        .from("roles")
        .select("id, status")
        .eq("id", roleId)
        .maybeSingle();

      if (queryError) {
        throw new Error(queryError.message);
      }

      return data as { id: string; status: RoleStatus } | null;
    },
    (row) => row.status === status,
    "角色不存在或无权修改"
  );
}

// 查询成员管理页面需要的角色信息
export async function getRoleSummary(id: string): Promise<RoleSummary | null> {
  const roleId = roleIdSchema.parse(id);

  const db = rdb();
  const { data, error } = await db
    .from("roles")
    .select("id, code, name, description, status")
    .eq("id", roleId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as RoleSummary | null;
}

// 查询角色成员列表
export async function getRoleMemberList(
  id: string,
  rawParams: RoleMemberListParams,
): Promise<{
  items: RoleMemberItem[];
  total: number;
}> {
  const roleId = roleIdSchema.parse(id);

  const params = roleListQuerySchema.parse(rawParams);

  const db = rdb();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = db
    .from("user_roles")
    .select(
      `
        id,
        user_id,
        assigned_by,
        created_at,
        users!inner (
          name,
          email,
          phone,
          status
        )
      `,
      { count: "exact" },
    )
    .eq("role_id", roleId);

  const search = buildIlikeOr(params.keyword, [
    "name",
    "email",
  ]);

  if (search) {
    query = query.or(search, {
      referencedTable: "users",
    });
  }

  if (params.status !== "all") {
    query = query.eq("users.status", params.status);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  type JoinedRow = {
    id: string;
    user_id: string;
    assigned_by: string | null;
    created_at: string;
    users: {
      name: string;
      email: string;
      phone: string | null;
      status: "pending" | "active" | "disabled";
    };
  };

  const rows = (data ?? []) as unknown as JoinedRow[];

  return {
    items: rows.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      name: row.users.name,
      email: row.users.email,
      phone: row.users.phone,
      status: row.users.status,
      assigned_by: row.assigned_by,
      created_at: row.created_at,
    })),
    total: count ?? 0,
  };
}

// 查询角色成员候选用户
export async function getRoleMemberCandidates(
  id: string,
  rawParams: RoleMemberCandidateParams,
): Promise<{
  items: RoleMemberCandidate[];
  total: number;
}> {
  const roleId = roleIdSchema.parse(id);

  const params = roleMemberCandidateQuerySchema.parse(rawParams);

  const db = rdb();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = db.from("users").select("id, name, email, phone, status", {
    count: "exact",
  });

  const search = buildIlikeOr(params.keyword, [
    "name",
    "email",
  ]);

  if (search) {
    query = query.or(search);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  type CandidateRow = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    status: "pending" | "active" | "disabled";
  };

  const users = (data ?? []) as CandidateRow[];

  // 当前页没有用户，不需要再查询关联关系
  if (users.length === 0) {
    return {
      items: [],
      total: count ?? 0,
    };
  }

  // 只查询当前页用户是否已经加入角色
  const ids = users.map((user) => user.id);

  const { data: relations, error: relationError } = await db
    .from("user_roles")
    .select("user_id")
    .eq("role_id", roleId)
    .in("user_id", ids);

  if (relationError) {
    throw new Error(relationError.message);
  }

  const memberIds = new Set(
    (relations ?? []).map((item) => item.user_id as string),
  );

  return {
    items: users.map((user) => ({
      ...user,
      alreadyMember: memberIds.has(user.id),
    })),
    total: count ?? 0,
  };
}

export class RoleMemberDuplicateError extends AppError {
  constructor() {
    super(
      "ROLE_MEMBER_DUPLICATE",
      "部分成员已被其他管理员同时添加，请刷新成员列表后重试",
    );

    this.name = "RoleMemberDuplicateError";
  }
}

export async function addRoleMembers(
  roleId: string,
  rawUserIds: string[],
): Promise<number> {
  const parsed = addRoleMembersSchema.parse({
    roleId,
    userIds: rawUserIds,
  });

  // 去掉本次提交中重复的用户 ID
  const userIds = Array.from(new Set(parsed.userIds));

  const db = rdb();
  // 先查询已经存在的关联关系
  const { data: existing, error: queryError } = await db
    .from("user_roles")
    .select("user_id")
    .eq("role_id", parsed.roleId)
    .in("user_id", userIds);

  if (queryError) {
    throw new Error(queryError.message);
  }

  const existingIds = new Set(
    (existing ?? []).map((item) => item.user_id as string),
  );

  const newUserIds = userIds.filter((userId) => !existingIds.has(userId));

  if (newUserIds.length === 0) {
    throw new Error("所选用户已经全部加入该角色");
  }

  const rows = newUserIds.map((userId) => ({
    role_id: parsed.roleId,
    user_id: userId,
  }));

  const { error } = await db.from("user_roles").insert(rows);

  if (error) {
    // 两个管理员可能同时添加同一个用户
    // 最终由数据库复合唯一约束保证不会重复
    if (isUniqueViolation(error)) {
      throw new RoleMemberDuplicateError();
    }

    if (String(error.code) === "23503") {
      throw new Error("用户或角色不存在，请刷新页面后重试");
    }

    throw new Error(error.message);
  }

  return newUserIds.length;
}

export async function removeRoleMember(
  roleId: string,
  memberId: string,
): Promise<void> {
  const parsedRoleId = roleIdSchema.parse(roleId);
  const parsedMemberId = uuidSchema.parse(memberId);

  const db = rdb();
  // 1. 删除之前先确认关系存在且当前用户可见
  const { data: existing, error: queryError } = await db
    .from("user_roles")
    .select("id")
    .eq("role_id", parsedRoleId)
    .eq("user_id", parsedMemberId)
    .maybeSingle();

  if (queryError) {
    throw new Error(queryError.message);
  }

  if (!existing) {
    throw new Error("成员关系不存在或无权操作");
  }

  // 2. 执行删除
  const { error } = await db
    .from("user_roles")
    .delete()
    .eq("role_id", parsedRoleId)
    .eq("user_id", parsedMemberId);

  if (error) {
    if (error.message.includes("LAST_SUPER_ADMIN")) {
      throw new Error("不能移除最后一个有效的超级管理员");
    }

    throw new Error(error.message);
  }

  // 3. 删除之后再读回
  // 如果仍然存在，说明删除没有真正生效
  await assertRemoved(
    async () => {
      const { data: remaining, error: verifyError } =
        await db
          .from("user_roles")
          .select("id")
          .eq("role_id", parsedRoleId)
          .eq("user_id", parsedMemberId)
          .maybeSingle();

      if (verifyError) {
        throw new Error(verifyError.message);
      }

      return remaining;
    },
    "成员关系不存在或无权操作"
  );
}

export async function getRolePermissionPageData(
  id: string,
): Promise<RolePermissionPageData | null> {
  const roleId = roleIdSchema.parse(id);

  const db = rdb();
  const role = await getRoleSummary(roleId);

  if (!role) {
    return null;
  }

  const [permissionResult, relationResult] = await Promise.all([
    db
      .from("permissions")
      .select("id, code, name, description, module, sort_order, status")
      .order("module", { ascending: true })
      .order("sort_order", { ascending: true })
      .order("code", { ascending: true }),

    db.from("role_permissions").select("permission_id").eq("role_id", roleId),
  ]);

  if (permissionResult.error) {
    throw new Error(permissionResult.error.message);
  }

  if (relationResult.error) {
    throw new Error(relationResult.error.message);
  }

  return {
    role,
    permissions: (permissionResult.data ?? []) as PermissionItem[],
    selectedPermissionIds: (relationResult.data ?? []).map(
      (item) => item.permission_id as string,
    ),
  };
}

export async function saveRolePermissions(
  roleId: string,
  addIds: string[],
  removeIds: string[],
): Promise<void> {
  const parsedRoleId = roleIdSchema.parse(roleId);

  const uniqueAddIds = Array.from(new Set(addIds));
  const uniqueRemoveIds = Array.from(new Set(removeIds));

  const db = rdb();

  const { error } = await db.rpc("save_role_permissions", {
    p_role_id: parsedRoleId,
    p_add_ids: uniqueAddIds,
    p_remove_ids: uniqueRemoveIds,
  });

  if (error) {
    throw mapDatabaseError(error, {
      ROLE_PERMISSION_FORBIDDEN: "没有分配角色权限的操作权限",
      ROLE_NOT_FOUND: "角色不存在，请刷新页面后重试",
      SUPER_ADMIN_PERMISSION_PROTECTED:
        "超级管理员的权限不可修改",
      CANNOT_GRANT_UNHELD_PERMISSION:
        "不能分配自己当前不拥有的权限",
      PERMISSION_DEPENDENCY_VIOLATION:
        "操作权限必须同时拥有同模块的查看权限",
      INVALID_OR_DISABLED_PERMISSION:
        "新增权限不存在或已经停用，请刷新页面",
      CONFLICTING_PERMISSION_CHANGES:
        "同一项权限不能同时新增和移除",
      TOO_MANY_PERMISSION_CHANGES:
        "本次权限变更数量超过限制",
    });
  }
}

// 查询用户可以分配的角色，以及该用户当前拥有的角色
export async function getUserRoleAssignmentData(
  userId: string,
): Promise<UserRoleAssignmentData> {
  const parsedUserId = uuidSchema.parse(userId);

  const db = rdb();
  const [roleResult, relationResult] = await Promise.all([
    db
      .from("roles")
      .select("id, code, name, description, status, is_system")
      .order("created_at", { ascending: true }),

    db
      .from("user_roles")
      .select("role_id")
      .eq("user_id", parsedUserId),
  ]);

  if (roleResult.error) {
    throw new Error(roleResult.error.message);
  }

  if (relationResult.error) {
    throw new Error(relationResult.error.message);
  }

  return {
    roles: (roleResult.data ?? []) as UserRoleOption[],
    selectedRoleIds: (relationResult.data ?? []).map(
      (item) => item.role_id as string,
    ),
  };
}

// 保存用户的角色关联
export async function saveUserRoles(
  userId: string,
  roleIds: string[],
): Promise<void> {
  const parsedUserId = uuidSchema.parse(userId);

  // 去重并校验每一个角色 ID
  const uniqueRoleIds = Array.from(
    new Set(roleIds.map((id) => uuidSchema.parse(id))),
  );

  const db = rdb();

  const { error } = await db.rpc("save_user_roles", {
    p_user_id: parsedUserId,
    p_role_ids: uniqueRoleIds,
  });

  if (error) {
    throw mapDatabaseError(error, {
      USER_ROLE_FORBIDDEN: "没有分配角色的操作权限",
      USER_NOT_FOUND: "用户不存在，请刷新后重试",
      ROLE_NOT_FOUND: "部分角色不存在或已经失效",
      SUPER_ADMIN_ASSIGN_FORBIDDEN:
        "只有超级管理员才能分配超级管理员角色",
      SUPER_ADMIN_REMOVE_FORBIDDEN:
        "只有超级管理员才能移除超级管理员角色",
      LAST_SUPER_ADMIN: "不能移除最后一个有效的超级管理员",
      USER_ROLE_SELF_ASSIGN_FORBIDDEN: "不能修改自己的角色",
    });
  }
}

// 查询指定角色的数据范围
export async function getRoleDataScopes(
  roleId: string,
): Promise<RoleDataScope[]> {
  const parsedRoleId = roleIdSchema.parse(roleId);

  const db = rdb();

  const { data, error } = await db
    .from("role_data_scopes")
    .select("*")
    .eq("role_id", parsedRoleId)
    .order("module");

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as RoleDataScope[];
}

// 保存角色的数据范围
export async function saveRoleDataScopes(
  roleId: string,
  rawScopes: RoleDataScopeInput[],
): Promise<void> {
  const parsedRoleId = roleIdSchema.parse(roleId);

  const scopes = roleDataScopesSchema.parse(rawScopes);

  const db = rdb();

  const { error } = await db.rpc("save_role_data_scopes", {
    p_role_id: parsedRoleId,
    p_scopes: scopes,
  });

  if (error) {
    throw mapDatabaseError(error, {
      ROLE_ASSIGN_DATA_SCOPES_FORBIDDEN:
        "没有配置数据权限的操作权限",
      USER_NOT_ACTIVE: "当前账号不可用，请重新登录",
      INVALID_DATA_SCOPE_FORMAT: "数据权限格式不正确",
      ROLE_NOT_FOUND: "角色不存在，请刷新页面后重试",
      SUPER_ADMIN_DATA_SCOPE_PROTECTED:
        "超级管理员的数据权限不可修改",
      DATA_SCOPE_MODULE_NOT_SUPPORTED:
        "暂不支持该业务模块的数据权限",
      INVALID_VIEW_SCOPE: "查看范围不合法",
      INVALID_EDIT_SCOPE: "修改范围不合法",
      INVALID_DATA_SCOPE_COMBINATION:
        "修改范围不能超过查看范围",
    });
  }
}
