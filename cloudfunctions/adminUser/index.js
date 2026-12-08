const cloudbaseNode = require("@cloudbase/node-sdk");

// 环境 ID，管理端 SDK 初始化时需要
const ENV_ID = process.env.CLOUDBASE_ENV_ID;

// 用于读取当前云函数调用者的真实身份
const nodeApp = cloudbaseNode.init({
  env: cloudbaseNode.SYMBOL_CURRENT_ENV,
});

// Manager Node SDK 实例
let managerPromise;

function getManager() {
  if (!ENV_ID) {
    throw new Error("缺少 CLOUDBASE_ENV_ID 环境变量");
  }

  if (!managerPromise) {
    // 云函数入口是 CommonJS（exports.main），
    // 用动态 import 加载管理端 SDK，并取默认导出
    managerPromise = import("@cloudbase/manager-node").then(
      (module) => {
        const CloudBase = module.default;

        return CloudBase.init({
          envId: ENV_ID,
        });
      }
    );
  }

  return managerPromise;
}

// 业务异常：信息可以直接展示给管理员
class BusinessError extends Error {
  constructor(message) {
    super(message);

    this.name = "BusinessError";
  }
}

// 每个操作对应的权限点
// 真正生效的权限判断在数据库端，这里只负责映射
const ACTION_PERMISSIONS = {
  enable: "users:set_status",
  disable: "users:set_status",
  reset_password: "users:reset_password",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 把字符串转换成 SQL 字面量
function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

// 可空值：null 或 undefined 转成 SQL 的 NULL
function nullableLiteral(value) {
  return value === null || value === undefined
    ? "NULL"
    : sqlLiteral(value);
}

// 执行查询，并把结果解析成二维数组
async function queryRows(manager, sql) {
  const result = await manager.database.executePGSql({
    Sql: sql,
  });

  return (result.Rows ?? []).map((row) => JSON.parse(row));
}

// ---------- 密码规则 ----------
// 必须和前端 schema.ts 中的 passwordSchema 保持一致
function validatePassword(password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new BusinessError("请输入新密码");
  }

  if (password.length < 8 || password.length > 32) {
    throw new BusinessError("密码长度必须在8～32位之间");
  }

  if (/\s/.test(password)) {
    throw new BusinessError("密码不能包含空白字符");
  }

  const categoryCount = [
    /[a-z]/,
    /[A-Z]/,
    /[0-9]/,
    /[^A-Za-z0-9\s]/,
  ].filter((pattern) => pattern.test(password)).length;

  if (categoryCount < 3) {
    throw new BusinessError(
      "密码至少包含大写字母、小写字母、数字、特殊字符中的三类"
    );
  }
}

// ---------- 身份和权限 ----------
// 获取当前调用者的真实 UID
async function getOperatorUid() {
  const { uid } = await nodeApp.auth().getUserInfo();

  if (!uid) {
    throw new BusinessError("当前请求没有有效的登录身份");
  }

  return uid;
}

// 验证调用者是有效管理员
// 让 SQL 自己判断条件，只返回计数，不在 JS 里解析布尔值
async function verifyOperator(
  manager,
  operatorUid,
  permissionCode
) {
  const rows = await queryRows(
    manager,
    `
      SELECT public.user_has_permission(
        ${sqlLiteral(operatorUid)},
        ${sqlLiteral(permissionCode)}
      )::text
    `
  );

  const allowed = rows[0]?.[0] === "true";

  if (!allowed) {
    throw new BusinessError("当前账号没有执行此操作的权限");
  }
}

// 查询目标业务用户
async function getTargetUser(manager, userId) {
  const rows = await queryRows(
    manager,
    `
      SELECT
        id::text,
        auth_user_id,
        status::text
      FROM public.users
      WHERE id = ${sqlLiteral(userId)}::uuid
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    throw new BusinessError("目标用户不存在");
  }

  const [id, authUserId, status] = rows[0];

  if (!authUserId) {
    throw new BusinessError(
      "该用户尚未绑定 CloudBase 认证账号，无法执行此操作"
    );
  }

  if (!["active", "disabled"].includes(status)) {
    throw new BusinessError("当前用户状态不支持此操作");
  }

  return {
    id,
    authUserId,
    status,
  };
}

// 查询 CloudBase 认证账号
async function getAuthUser(manager, uid) {
  const result = await manager.user.describeUserList({
    uidList: [uid],
  });

  const user = result.Data?.UserList?.find(
    (item) => item.Uid === uid
  );

  if (!user) {
    throw new BusinessError("CloudBase 认证账号不存在");
  }

  if (!["ACTIVE", "BLOCKED"].includes(user.UserStatus)) {
    throw new BusinessError("无法识别 CloudBase 认证账号状态");
  }

  return {
    uid: user.Uid,
    status: user.UserStatus,
  };
}

// ---------- 操作日志 ----------
// 日志写入失败不应该让已经成功的操作回滚
// 日志里没有任何密码相关的字段
async function writeOperationLog(
  manager,
  { userId, operatorUid, action, fromStatus, toStatus }
) {
  try {
    await manager.database.executePGSql({
      Sql: `
        INSERT INTO public.user_operation_logs (
          user_id,
          operator_auth_user_id,
          action,
          from_status,
          to_status
        )
        VALUES (
          ${sqlLiteral(userId)}::uuid,
          ${sqlLiteral(operatorUid)},
          ${sqlLiteral(action)},
          ${nullableLiteral(fromStatus)},
          ${nullableLiteral(toStatus)}
        )
      `,
    });
  } catch (error) {
    console.error("操作日志写入失败", error?.message);
  }
}

// ---------- 启用和禁用 ----------
// 友好提示：真正的保证来自数据库触发器
async function checkLastAdmin(manager, targetUser) {
  const rows = await queryRows(
    manager,
    `
      SELECT
        EXISTS (
          SELECT 1
          FROM public.user_roles ur
          JOIN public.roles r ON r.id = ur.role_id
          WHERE ur.user_id = ${sqlLiteral(targetUser.id)}::uuid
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
    `
  );

  const [isSuperAdmin, activeCount] = rows[0] ?? [];

  // 目标用户不属于超级管理员，不需要保护
  if (isSuperAdmin !== "true") {
    return;
  }

  if (Number(activeCount ?? 0) <= 1) {
    throw new BusinessError(
      "当前用户是最后一个有效超级管理员，不能禁用"
    );
  }
}

async function changeStatus(
  manager,
  { operatorUid, targetUser, action }
) {
  // 禁止管理员禁用自己的账号
  if (
    action === "disable" &&
    targetUser.authUserId === operatorUid
  ) {
    throw new BusinessError("不能禁用自己的账号");
  }

  if (action === "disable") {
    await checkLastAdmin(manager, targetUser);
  }

  const authUser = await getAuthUser(
    manager,
    targetUser.authUserId
  );

  const nextBusinessStatus =
    action === "disable" ? "disabled" : "active";

  const nextAuthStatus =
    action === "disable" ? "BLOCKED" : "ACTIVE";

  // 两个状态都已经是目标状态，无需重复修改
  if (
    targetUser.status === nextBusinessStatus &&
    authUser.status === nextAuthStatus
  ) {
    return {
      success: true,
      message: "用户状态已经是目标状态",
    };
  }

  // 记录认证账号是否已经被修改，用于失败回滚
  let authChanged = false;

  try {
    // 1. 修改 CloudBase 认证账号状态
    if (authUser.status !== nextAuthStatus) {
      const authResult = await manager.user.modifyUser({
        uid: targetUser.authUserId,
        userStatus: nextAuthStatus,
      });

      if (authResult.Data?.Success !== true) {
        throw new Error("CloudBase 认证账号状态修改失败");
      }

      authChanged = true;
    }

    // 2. 条件更新业务用户状态
    if (targetUser.status !== nextBusinessStatus) {
      const updateResult =
        await manager.database.executePGSql({
          Sql: `
            UPDATE public.users
            SET status = ${sqlLiteral(nextBusinessStatus)}
            WHERE id = ${sqlLiteral(targetUser.id)}::uuid
              AND status = ${sqlLiteral(targetUser.status)}
          `,
        });

      if (updateResult.AffectedRows !== 1) {
        throw new BusinessError(
          "用户状态已被其他操作修改，请刷新列表后重试"
        );
      }

      await writeOperationLog(manager, {
        userId: targetUser.id,
        operatorUid,
        action,
        fromStatus: targetUser.status,
        toStatus: nextBusinessStatus,
      });
    }

    return {
      success: true,
      message:
        action === "disable" ? "用户已禁用" : "用户已启用",
    };
  } catch (error) {
    // 认证账号已经修改时，尝试恢复原状态
    if (authChanged) {
      try {
        const rollbackResult = await manager.user.modifyUser({
          uid: targetUser.authUserId,
          userStatus: authUser.status,
        });

        if (rollbackResult.Data?.Success !== true) {
          throw new Error("认证账号恢复失败");
        }
      } catch (rollbackError) {
        console.error(
          "认证账号回滚失败",
          rollbackError?.message
        );

        throw new BusinessError(
          "业务状态更新失败，认证账号自动恢复也失败，请管理员检查 CloudBase 用户状态和业务用户状态"
        );
      }
    }

    // 数据库触发器拒绝了禁用最后一个有效超级管理员
    if (
      String(error?.message ?? "").includes("LAST_SUPER_ADMIN")
    ) {
      throw new BusinessError(
        "当前用户是最后一个有效超级管理员，不能禁用"
      );
    }

    throw error;
  }
}

// ---------- 重置密码 ----------
async function resetPassword(
  manager,
  { operatorUid, targetUser, password }
) {
  // 自己的密码不能通过后台重置
  if (targetUser.authUserId === operatorUid) {
    throw new BusinessError(
      "不能通过管理后台重置自己的密码"
    );
  }

  // 确认认证账号存在
  await getAuthUser(manager, targetUser.authUserId);

  const result = await manager.user.modifyUser({
    uid: targetUser.authUserId,
    password,
  });

  if (result.Data?.Success !== true) {
    throw new BusinessError("CloudBase 用户密码修改失败");
  }

  await writeOperationLog(manager, {
    userId: targetUser.id,
    operatorUid,
    action: "reset_password",
  });

  return {
    success: true,
    message: "用户密码重置成功",
  };
}

// ---------- 请求入口 ----------
async function handleRequest(event) {
  const { action, userId, password } = event ?? {};

  // 1. 先做不需要访问外部系统的参数校验
  const permissionCode = ACTION_PERMISSIONS[action];

  if (!permissionCode) {
    throw new BusinessError("不支持的操作");
  }

  if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
    throw new BusinessError("用户 ID 不合法");
  }

  if (action === "reset_password") {
    validatePassword(password);
  }

  // 2. 获取真实调用者，并验证对应权限
  const operatorUid = await getOperatorUid();

  const manager = await getManager();

  await verifyOperator(
    manager,
    operatorUid,
    permissionCode
  );

  // 3. 查询目标用户
  const targetUser = await getTargetUser(manager, userId);

  // 4. 按 action 分发
  if (action === "reset_password") {
    return resetPassword(manager, {
      operatorUid,
      targetUser,
      password,
    });
  }

  return changeStatus(manager, {
    operatorUid,
    targetUser,
    action,
  });
}

exports.main = async (event, context) => {
  try {
    return await handleRequest(event);
  } catch (error) {
    // 日志里只记录请求 ID、操作类型和错误信息
    // 不打印 event，避免把密码写进日志
    console.error("adminUser 执行失败", {
      requestId: context?.requestId,
      action: event?.action,
      message: error?.message,
    });

    return {
      success: false,
      message:
        error instanceof BusinessError
          ? error.message
          : "操作失败，请检查云函数日志",
    };
  }
};