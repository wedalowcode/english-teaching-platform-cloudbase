// 管理端云函数的 SQL 集中入口
// Manager SDK 的 executePGSql 只接受整条 Sql 字符串，
// 不支持参数占位符，因此所有动态值都必须经过 literal()/uuid() 转义，
// 业务代码不再自行拼接 SQL。

// 把 JavaScript 值转换成 SQL 字面量
function literal(value) {
  if (value === null || value === undefined) {
    return "NULL";
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }

  return `'${String(value).replace(/'/g, "''")}'`;
}

// UUID 字面量
function uuid(value) {
  return `${literal(value)}::uuid`;
}

// 执行查询，并把结果解析成二维数组
async function queryRows(manager, sql) {
  const result = await manager.database.executePGSql({
    Sql: sql,
  });

  return (result.Rows ?? []).map((row) => JSON.parse(row));
}

// 执行写操作，返回原始结果（含 AffectedRows）
async function execute(manager, sql) {
  return manager.database.executePGSql({
    Sql: sql,
  });
}

// 所有动态 SQL 都在这里维护，新增语句请继续加到这个对象
const queries = {
  // 判断指定认证账号是否拥有某个权限码
  userHasPermission(operatorUid, permissionCode) {
    return `
      SELECT public.user_has_permission(
        ${literal(operatorUid)},
        ${literal(permissionCode)}
      )::text
    `;
  },

  // 按业务用户 ID 查询用户
  userById(userId) {
    return `
      SELECT
        id::text,
        auth_user_id,
        status::text
      FROM public.users
      WHERE id = ${uuid(userId)}
      LIMIT 1
    `;
  },

  // 写入操作日志
  insertOperationLog({
    userId,
    operatorUid,
    action,
    fromStatus,
    toStatus,
  }) {
    return `
      INSERT INTO public.user_operation_logs (
        user_id,
        operator_auth_user_id,
        action,
        from_status,
        to_status
      )
      VALUES (
        ${uuid(userId)},
        ${literal(operatorUid)},
        ${literal(action)},
        ${literal(fromStatus)},
        ${literal(toStatus)}
      )
    `;
  },

  // 查询目标用户是否超级管理员，以及系统中有效超级管理员数量
  superAdminStatus(userId) {
    return `
      SELECT
        EXISTS (
          SELECT 1
          FROM public.user_roles ur
          JOIN public.roles r ON r.id = ur.role_id
          WHERE ur.user_id = ${uuid(userId)}
            AND r.code = 'super_admin'
        )::text AS is_super_admin,
        (
          SELECT COUNT(*)::text
          FROM public.users u
          JOIN public.user_roles ur2
            ON ur2.user_id = u.id
          JOIN public.roles r2
            ON r2.id = ur2.role_id
          WHERE r2.code = 'super_admin'
            AND u.status = 'active'
            AND r2.status = 'active'
            AND u.auth_user_id IS NOT NULL
        ) AS active_super_admin_count
    `;
  },

  // 条件更新业务用户状态
  // 带上原状态，避免并发操作互相覆盖
  updateUserStatus({
    userId,
    currentStatus,
    nextStatus,
  }) {
    return `
      UPDATE public.users
      SET status = ${literal(nextStatus)}
      WHERE id = ${uuid(userId)}
        AND status = ${literal(currentStatus)}
    `;
  },
};

module.exports = {
  literal,
  uuid,
  queryRows,
  execute,
  queries,
};
