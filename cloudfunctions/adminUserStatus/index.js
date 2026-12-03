const cloudbaseNode = require("@cloudbase/node-sdk");

// 云函数所在的环境 ID，管理端 SDK 初始化时需要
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
    // 如果你安装的版本可以直接 require，也可以改成 require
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

// 业务异常：这类错误的信息可以直接展示给管理员
class BusinessError extends Error {
  constructor(message) {
    super(message);

    this.name = "BusinessError";
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 把字符串转换成 SQL 字面量
function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

// 执行查询，并把结果解析成二维数组
async function queryRows(manager, sql) {
  const result = await manager.database.executePGSql({
    Sql: sql,
  });

  return (result.Rows ?? []).map((row) => JSON.parse(row));
}

async function getOperatorUid() {
  const { uid } = await nodeApp.auth().getUserInfo();

  if (!uid) {
    throw new BusinessError("当前请求没有有效的登录身份");
  }

  return uid;
}

async function verifyOperator(manager, operatorUid) {
  // 用 SQL 自己判断管理员条件，只返回计数
  const rows = await queryRows(
    manager,
    `
      SELECT COUNT(*)::text
      FROM public.users
      WHERE auth_user_id = ${sqlLiteral(operatorUid)}
        AND status = 'active'
        AND is_admin IS TRUE
    `
  );

  const count = Number(rows[0]?.[0] ?? 0);

  if (count !== 1) {
    throw new BusinessError("当前账号没有管理员操作权限");
  }
}

async function getTargetUser(manager, userId) {
  const rows = await queryRows(
    manager,
    `
      SELECT
        id::text,
        auth_user_id,
        status::text,
        (is_admin IS TRUE)::text
      FROM public.users
      WHERE id = ${sqlLiteral(userId)}::uuid
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    throw new BusinessError("目标用户不存在");
  }

  const [id, authUserId, status, isAdmin] = rows[0];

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
    // (is_admin IS TRUE)::text 的结果一定是 true 或 false
    isAdmin: isAdmin === "true",
  };
}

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
    throw new BusinessError(
      "无法识别 CloudBase 认证账号状态"
    );
  }

  return {
    uid: user.Uid,
    status: user.UserStatus,
  };
}

// 友好提示：真正的保证来自数据库触发器
async function checkLastAdmin(manager, targetUser) {
  if (!targetUser.isAdmin) {
    return;
  }

  const rows = await queryRows(
    manager,
    `
      SELECT COUNT(*)::text
      FROM public.users
      WHERE status = 'active'
        AND is_admin IS TRUE
        AND auth_user_id IS NOT NULL
    `
  );

  const activeAdminCount = Number(rows[0]?.[0] ?? 0);

  if (activeAdminCount <= 1) {
    throw new BusinessError(
      "当前用户是最后一个正常管理员，不能禁用"
    );
  }
}

// 写入状态变更日志
// 日志写入失败不应该让已经成功的状态变更回滚
async function writeStatusLog(
  manager,
  { userId, operatorUid, action, fromStatus, toStatus }
) {
  try {
    await manager.database.executePGSql({
      Sql: `
        INSERT INTO public.user_status_logs (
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
          ${sqlLiteral(fromStatus)},
          ${sqlLiteral(toStatus)}
        )
      `,
    });
  } catch (error) {
    console.error("状态变更日志写入失败", error);
  }
}

async function changeUserStatus(event) {
  const { userId, action } = event ?? {};

  // 1. 校验参数
  if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
    throw new BusinessError("用户 ID 不合法");
  }

  if (!["enable", "disable"].includes(action)) {
    throw new BusinessError("不支持的用户状态操作");
  }

  // 2. 获取真实调用者 UID
  const operatorUid = await getOperatorUid();

  // 3. 获取 Manager Node SDK 实例
  const manager = await getManager();

  // 4. 验证调用者是否为有效管理员
  await verifyOperator(manager, operatorUid);

  // 5. 查询目标业务用户
  const targetUser = await getTargetUser(manager, userId);

  // 6. 禁止管理员禁用自己的账号
  if (
    action === "disable" &&
    targetUser.authUserId === operatorUid
  ) {
    throw new BusinessError("不能禁用自己的账号");
  }

  // 7. 检查最后一个管理员（友好提示）
  if (action === "disable") {
    await checkLastAdmin(manager, targetUser);
  }

  // 8. 查询 CloudBase 认证账号
  const authUser = await getAuthUser(
    manager,
    targetUser.authUserId
  );

  // 9. 计算目标状态
  const nextBusinessStatus =
    action === "disable" ? "disabled" : "active";

  const nextAuthStatus =
    action === "disable" ? "BLOCKED" : "ACTIVE";

  // 10. 两个状态都已经是目标状态，无需重复修改
  if (
    targetUser.status === nextBusinessStatus &&
    authUser.status === nextAuthStatus
  ) {
    return {
      success: true,
      status: nextBusinessStatus,
      message: "用户状态已经是目标状态",
    };
  }

  // 11. 记录认证账号是否已经被修改，用于失败回滚
  let authChanged = false;

  try {
    // 12. 修改 CloudBase 认证账号状态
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

    // 13. 条件更新业务用户状态
    if (targetUser.status !== nextBusinessStatus) {
      const updateResult =
        await manager.database.executePGSql({
          Sql: `
            UPDATE public.users
            SET status = ${sqlLiteral(nextBusinessStatus)}
            WHERE id = ${sqlLiteral(userId)}::uuid
              AND status = ${sqlLiteral(targetUser.status)}
          `,
        });

      if (updateResult.AffectedRows !== 1) {
        throw new BusinessError(
          "用户状态已被其他操作修改，请刷新列表后重试"
        );
      }

      // 14. 记录操作日志
      await writeStatusLog(manager, {
        userId,
        operatorUid,
        action,
        fromStatus: targetUser.status,
        toStatus: nextBusinessStatus,
      });
    }

    return {
      success: true,
      status: nextBusinessStatus,
      message:
        action === "disable" ? "用户已禁用" : "用户已启用",
    };
  } catch (error) {
    // 15. 认证账号已经修改时，尝试恢复原状态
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
        console.error("认证账号回滚失败", rollbackError);

        throw new BusinessError(
          "业务状态更新失败，认证账号自动恢复也失败，请管理员检查 CloudBase 用户状态和业务用户状态"
        );
      }
    }

    // 数据库触发器拒绝了禁用最后一个管理员
    if (String(error?.message ?? "").includes("LAST_ACTIVE_ADMIN")) {
      throw new BusinessError(
        "当前用户是最后一个正常管理员，不能禁用"
      );
    }

    throw error;
  }
}

exports.main = async (event, context) => {
  try {
    return await changeUserStatus(event);
  } catch (error) {
    console.error("adminUserStatus 执行失败", {
      requestId: context?.requestId,
      error,
    });

    return {
      success: false,
      message:
        error instanceof BusinessError
          ? error.message
          : "用户状态操作失败，请检查云函数日志",
    };
  }
};