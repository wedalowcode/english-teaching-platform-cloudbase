@[TOC](目录)

# 一、功能目标

前面已经完成了用户列表、新增用户、编辑用户资料，以及启用和禁用用户。

本篇继续完善用户管理，在用户列表的操作列增加“重置密码”。

管理员点击按钮后，弹出密码重置窗口，填写新密码和确认密码。前端实时检查密码规则，两次密码一致且符合规则后，才能提交。

重置成功后，页面提示操作成功，并留下一条操作日志。

除了功能本身，本篇还要解决前面几篇积累下来的几个工程问题，让后续模块可以直接复用：

1. 两个云函数复制了大量相同代码，合并成一个 `adminUser` 云函数，用 `action` 分发操作。
2. 状态日志表只能记录启用、禁用，泛化成通用的用户操作日志。
3. 密码校验规则放进 `schema.ts`，弹窗复用第06篇的 React Hook Form + Zod + Field 表单体系。
4. 用户列表页越来越臃肿，把操作列抽成独立的 `UserRowActions` 组件。

本篇完成后，用户管理具备以下功能：

- 用户列表、搜索、分页和状态筛选。
- 新增用户。
- 编辑用户资料。
- 启用和禁用用户。
- 管理员重置用户密码。
- 用户操作日志。

本篇的目录变化如下：

```text
cloudbase/
└── migrations/
    └── <时间戳>_generalize_user_operation_logs.sql   ← 新增

cloudfunctions/
└── adminUser/                                         ← 新增（取代 adminUserStatus）
    ├── index.js
    └── package.json

cloudbaserc.json                                       ← 修改

src/
├── components/
│   └── common/
│       └── form/
│           ├── FormInput.tsx                          ← 修改
│           └── FormFooter.tsx                         ← 修改
├── modules/
│   └── users/
│       ├── components/
│       │   ├── ResetPasswordDialog.tsx                ← 新增
│       │   └── UserRowActions.tsx                     ← 新增
│       ├── schema.ts                                  ← 修改
│       ├── types.ts                                   ← 修改
│       └── service.ts                                 ← 修改
└── pages/
    └── admin/
        └── users/
            └── UserListPage.tsx                       ← 修改
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/025bbf672af145a2b755945eebb79760.png)
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/7daf86c6e7f34b17868e258e06b6cd01.png)

# 二、设计决策

## 2.1 密码存在哪里？

当前项目使用 CloudBase Auth 管理用户认证信息，使用 `public.users` 保存业务用户资料。

| 数据 | 存储位置 | 作用 |
| --- | --- | --- |
| 用户姓名 | `public.users` | 业务资料 |
| 邮箱 | `public.users`、CloudBase Auth | 业务资料及认证账号关联 |
| 手机号 | `public.users` | 业务资料 |
| 用户状态 | `public.users`、CloudBase Auth | 业务状态和认证状态 |
| 登录密码 | CloudBase Auth | 用户身份认证 |

**密码不能保存到 `public.users`。**

管理员重置密码，本质上是调用 CloudBase 的用户管理接口，修改指定认证用户的密码。

## 2.2 CloudBase 提供了什么接口

CloudBase Manager Node SDK 的 `app.user.modifyUser()` 可以修改用户信息，包括密码和用户状态：

```js
await manager.user.modifyUser({
  uid: "CloudBase认证用户UID",
  password: "NewPass@2026",
});
```

这里有三点需要注意：

- `uid` 是 CloudBase Auth 中的用户 UID，不是 `public.users.id`，而是业务用户表中的 `auth_user_id`。
- 官方文档明确说明：`password` 传空字符串，会被忽略，接口仍然返回成功。所以服务端必须先校验密码非空，不能依赖接口自己拒绝。
- 接口成功的标志是返回值里的 `Data.Success` 为 `true`。

## 2.3 密码规则：哪些来自官方，哪些是本项目的约束

不要把自己随手定的规则，当作平台的规则。本篇把两类规则分开：

| 规则 | 来源 |
| --- | --- |
| 长度 8～32 位 | CloudBase 官方文档 |
| 大写字母、小写字母、数字、特殊字符中，至少包含三类 | CloudBase 官方文档 |
| 不能包含空白字符 | 本项目约束：避免复制粘贴时带入首尾空格 |

官方文档没有说明“允许哪些特殊字符”和“首字符是否有限制”。所以本篇不额外限制这两点：任何非字母、非数字、非空白的字符，都算作“特殊字符”。

如果平台因为其他规则拒绝了某个密码，接口会报错，云函数会记录日志并提示管理员。验证阶段，我们会用真实接口测试边界情况，再决定要不要补充规则。

## 2.4 谁可以重置谁的密码

重置密码比启用、禁用敏感得多：管理员重置了另一个人的密码，就可以用新密码登录对方的账号。所以需要明确规则：

| 场景 | 本篇的处理 |
| --- | --- |
| 有效管理员重置普通用户的密码 | 允许，并记录日志 |
| 有效管理员重置另一位管理员的密码 | 允许，并记录日志。后续 RBAC 可以进一步限制为超级管理员 |
| 管理员重置自己的密码 | 拒绝。自己的密码应该走“修改密码”流程，而不是后台重置 |
| 重置没有绑定认证账号的用户 | 拒绝 |
| 普通用户、未登录用户调用 | 拒绝 |

自己忘记密码的找回流程，会在后续单独实现。在此之前，如果管理员自己需要改密码，可以在 CloudBase 控制台的用户管理里处理。

## 2.5 管理员设置密码，还是发送重置邮件？

“管理员直接设置新密码”有一个天然的安全代价：管理员知道了用户的密码。

更常规的做法是给用户发一封重置邮件，让用户自己设置新密码。系统本来就使用了邮箱验证码，这是更好的长期方案。

本篇选择管理员直接设置，是因为：

- 实现简单，不依赖邮件通道和用户的邮箱可用性。
- 内部管理系统里，管理员代用户重置密码是常见的运营场景。

作为补偿：

- 所有重置操作都记录日志。
- 密码不写入日志。
- 重置之后，建议把新密码通过安全的渠道告知用户，并要求用户登录后自行修改。

邮件重置作为后续功能，本文不做具体实现，相关接口也没有在这里验证。

## 2.6 为什么合并成一个云函数

第08篇创建了 `adminUserStatus`。如果本篇再新建一个 `adminResetPassword`，两个函数里有大约 80 行完全相同的代码：

- `BusinessError`
- `sqlLiteral`、`queryRows`
- `getManager`
- `getOperatorUid`
- `verifyOperator`
- `getTargetUser`

后面做角色分配、账号绑定等管理员操作时，还会再复制一份。

云函数是分别打包部署的，彼此之间不方便共享代码。所以更好的做法，是把这些管理员操作合并成一个 `adminUser` 云函数，用 `action` 区分具体操作：

| action | 作用 |
| --- | --- |
| `enable` | 启用用户 |
| `disable` | 禁用用户 |
| `reset_password` | 重置密码 |

这样初始化、身份验证、管理员校验、配置和冷启动都只有一份，以后新增操作只需要增加一个分支。

# 三、数据库：把状态日志泛化成操作日志

## 3.1 为什么要修改日志表

第08篇的 `user_status_logs` 表有两处限制：

- `action` 的 CHECK 约束只允许 `enable` 和 `disable`。
- `from_status` 和 `to_status` 是 `NOT NULL`。

重置密码既不是启用、禁用，也没有“状态变化”，记录不进去。

所以我们把它泛化成通用的用户操作日志：

- 表名改为 `user_operation_logs`。
- `action` 增加 `reset_password`。
- 状态列允许为空。

## 3.2 创建迁移文件

```bash
tcb db pg migration new generalize_user_operation_logs
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/202740cad4c2458db9b96cc89df95df9.png)

写入：

```sql
-- 1. 表和索引改名
ALTER TABLE public.user_status_logs
RENAME TO user_operation_logs;

ALTER INDEX public.user_status_logs_user_id_idx
RENAME TO user_operation_logs_user_id_idx;

-- 2. 删除 action 字段上原有的 CHECK 约束
-- 约束的名字由数据库自动生成，这里按定义查找，避免写死名字
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.user_operation_logs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%action%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.user_operation_logs DROP CONSTRAINT %I',
      c.conname
    );
  END LOOP;
END;
$$;

-- 3. 增加新的 CHECK 约束
ALTER TABLE public.user_operation_logs
ADD CONSTRAINT user_operation_logs_action_check
CHECK (action IN ('enable', 'disable', 'reset_password'));

-- 4. 重置密码没有状态变化，状态列允许为空
ALTER TABLE public.user_operation_logs
ALTER COLUMN from_status DROP NOT NULL,
ALTER COLUMN to_status DROP NOT NULL;
```

## 3.3 理解这个迁移

**1. RLS 和权限不需要重新设置。**

表改名之后，上一篇已经开启的 RLS，以及对 `anon` 和 `authenticated` 的权限回收都跟着表走，不需要重新写。

**2. 为什么不直接写死约束名？**

第08篇建表时，CHECK 约束是写在列定义里的，名字由 PostgreSQL 自动生成。这里用 `pg_get_constraintdef` 按内容查找，不依赖具体名字，这样在不同环境里都能执行。

**3. 密码不进日志。**

这张表只记录“谁、对谁、做了什么、什么时候”，不会有任何字段保存密码。

## 3.4 执行迁移

```bash
tcb db pg migration up -e <环境ID> --dry-run
```

确认执行计划中包含新文件，再正式执行：

```bash
tcb db pg migration up -e <环境ID>
```

执行完成后，可以在 SQL 编辑器检查约束是否已经更新：

```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.user_operation_logs'::regclass
  AND contype = 'c';
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/f63b250a7fb845129c900390f619bc89.png)

预期只有一条约束，内容里包含 `reset_password`。

# 四、合并云函数 adminUser

## 4.1 创建目录和依赖

在项目根目录新建：

```text
cloudfunctions/
└── adminUser/
    ├── index.js
    └── package.json
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/3bbf8911388740c0b059d3e2e6c258f7.png)

`package.json` 的内容，直接参照第08篇 `adminUserStatus` 的 `package.json`，只把 `name` 改成 `adminUser`，`dependencies` 原样保留，保证两个 SDK 的版本和之前验证过的一致：

```json
{
  "name": "adminUser",
  "version": "1.0.0",
  "private": true,
  "main": "index.js",
  "dependencies": {
    "@cloudbase/manager-node": "保持和 adminUserStatus 一致",
    "@cloudbase/node-sdk": "保持和 adminUserStatus 一致"
  }
}
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/7ef48525e6ae45458dee4b54c758f594.png)

如果是全新项目，没有旧函数可以参照，在目录下执行：

```bash
npm install @cloudbase/node-sdk @cloudbase/manager-node
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/b71795ed2d2a4abc8506ffe809900a07.png)

安装后确认 `@cloudbase/manager-node` 的版本不低于 5.4.0。

## 4.2 编写 index.js

`cloudfunctions/adminUser/index.js` 的完整代码如下。它包含第08篇的启用、禁用逻辑，以及本篇新增的重置密码。

```js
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

const ACTIONS = ["enable", "disable", "reset_password"];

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
async function verifyOperator(manager, operatorUid) {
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

// 查询目标业务用户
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
    isAdmin: isAdmin === "true",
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

    // 数据库触发器拒绝了禁用最后一个管理员
    if (
      String(error?.message ?? "").includes("LAST_ACTIVE_ADMIN")
    ) {
      throw new BusinessError(
        "当前用户是最后一个正常管理员，不能禁用"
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
  if (!ACTIONS.includes(action)) {
    throw new BusinessError("不支持的操作");
  }

  if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
    throw new BusinessError("用户 ID 不合法");
  }

  if (action === "reset_password") {
    validatePassword(password);
  }

  // 2. 获取真实调用者，并验证管理员权限
  const operatorUid = await getOperatorUid();

  const manager = await getManager();

  await verifyOperator(manager, operatorUid);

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
```

## 4.3 理解合并后的结构

请求进来之后，按下面的顺序处理：

```text
校验 action 和用户 ID
        ↓
重置密码时，先校验密码规则
        ↓
获取真实调用者 UID
        ↓
验证调用者是有效管理员
        ↓
查询目标用户（必须已绑定认证账号）
        ↓
   ┌────────┴────────┐
启用 / 禁用          重置密码
changeStatus        resetPassword
   └────────┬────────┘
        ↓
写入操作日志，返回结果
```

前半段（校验、身份、管理员验证、查询目标用户）对所有操作都一样，只写一份。以后新增“分配角色”之类的操作，只需要增加一个 action 和一个处理函数。

## 4.4 重置密码相关的安全设计

**第一，先校验便宜的东西。**

参数和密码规则的校验不需要访问任何外部系统，所以放在最前面。不合法的请求不会消耗身份验证和数据库查询的开销。

**第二，不能重置自己的密码。**

```js
if (targetUser.authUserId === operatorUid) {
  throw new BusinessError("不能通过管理后台重置自己的密码");
}
```

**第三，密码只传给 CloudBase，不经过其他任何地方。**

- 密码不写入业务数据库。
- 操作日志里没有密码字段。
- 入口的错误日志里只记录请求 ID、操作类型和错误信息，不打印 `event`。

**第四，服务端必须再校验一次密码。**

前端校验只是为了改善体验。官方文档说明，`password` 为空字符串时接口会忽略它，却仍然返回成功。如果服务端不拦截空密码，管理员会看到“重置成功”，实际上密码并没有被修改。

**第五，密码规则要和前端保持一致。**

云函数和前端是两个独立的代码包，没法共享同一份 Zod Schema，所以 `validatePassword` 里的规则需要手动和前端 `schema.ts` 里的 `passwordSchema` 保持一致。验证阶段会逐条测试边界值，确认两边结论相同。

# 五、配置并部署 adminUser

## 5.1 修改 cloudbaserc.json

打开项目根目录的 `cloudbaserc.json`，把原来的 `adminUserStatus` 配置替换成 `adminUser`：

```json
{
  "envId": "你的环境ID",
  "functionRoot": "./cloudfunctions",
  "functions": [
    {
      "name": "adminUser",
      "runtime": "Nodejs20.19",
      "timeout": 20,
      "memorySize": 256,
      "installDependency": true,
      "envVariables": {
        "CLOUDBASE_ENV_ID": "你的环境ID"
      }
    }
  ]
}
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/0570460c543a473e9f51a7d673d6593e.png)

环境 ID 请替换成你自己的，教程里不写真实值。`runtime` 沿用第08篇里已经验证过的值。

## 5.2 部署新函数

```bash
tcb fn deploy adminUser --force -e <环境ID>
```

部署完成后确认：

```bash
tcb fn list -e <环境ID>
```

此时线上同时存在旧的 `adminUserStatus` 和新的 `adminUser`。

**先不要删除旧函数。**

前端还在调用旧函数，需要等第七节把前端切换到 `adminUser`，并且验证通过之后，再清理旧函数。清理步骤见第八节的最后一项。

## 5.3 关于调用权限

和第08篇一样，函数允许谁调用、怎么鉴权，请以控制台当前的配置和官方文档为准。

无论怎么配置，函数内部的 `verifyOperator()` 才是最终防线，验证阶段会实测未登录调用和普通用户调用都被拒绝。

# 六、先验证最关键的假设

整个功能建立在一个假设上：

**`modifyUser` 修改的密码，就是用户用邮箱和密码登录时使用的那个密码。**

如果这个假设不成立，后面做的界面都没有意义。所以在写任何前端代码之前，先用最小的方式验证它。

## 6.1 临时暴露 cloudbase 实例

打开 `src/lib/cloudbase.ts`，在文件末尾临时增加：

```ts
// 仅用于本篇的临时验证，验证完成后立刻删除
if (import.meta.env.DEV) {
  (window as unknown as { __cb: typeof cloudbase }).__cb =
    cloudbase;
}
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/3c498538cace4d52b970018abf97c844.png)

这段代码只在开发环境生效，让我们可以在浏览器控制台里直接调用云函数。

## 6.2 准备测试账号

准备一个测试用户：

- 已经注册，并且完成了邮箱验证。
- 在 `public.users` 里已经有对应的业务用户，并且 `auth_user_id` 不为空。
- 状态是 `active`。

在 SQL 编辑器里查出它的业务用户 ID：

```sql
SELECT id, name, email, auth_user_id, status
FROM public.users
WHERE email = '测试用户的邮箱';
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/c2a90e3aca05493e906bdad96db3ce65.png)

## 6.3 调用云函数

启动项目，用**管理员账号**登录：

```bash
pnpm dev
```

打开浏览器控制台，执行：

```js
await __cb.callFunction({
  name: "adminUser",
  data: {
    action: "reset_password",
    userId: "测试用户的业务用户ID",
    password: "Test@12345",
  },
});
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/09214f390cce49fb8c82340ba4588014.png)

预期返回里的 `result` 是：

```js
{ success: true, message: "用户密码重置成功" }
```

如果返回的是“当前账号没有管理员操作权限”，说明云函数拿到的调用者 UID 和 `public.users.auth_user_id` 对不上。这和第08篇的第一项检查是同一个问题，先回到那里排查。

## 6.4 用新密码登录

退出管理员账号，用测试用户的邮箱和新密码 `Test@12345` 登录。

预期：

- 新密码可以登录。
- 旧密码不能再登录。

如果新密码登录失败，说明假设不成立，**先停下来**，弄清楚 `modifyUser` 改的是哪个凭据，再继续后面的步骤。

再检查操作日志：

```sql
SELECT action, operator_auth_user_id, from_status, to_status, created_at
FROM public.user_operation_logs
ORDER BY created_at DESC
LIMIT 3;
```

预期有一条 `reset_password`，状态列为空。

## 6.5 删除临时代码

验证通过后，立刻删除第 6.1 节增加的那段代码。

# 七、前端实现

假设验证通过，开始写前端。

## 7.1 修改类型

打开 `src/modules/users/types.ts`。

第08篇定义的 `ChangeUserStatusResult` 带有 `status` 字段，而合并后的云函数对所有操作返回统一的结果。把它替换成：

```ts
// 管理员操作云函数的统一返回结果
export type AdminUserActionResult = {
  success: boolean;
  message: string;
};
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/a0a741e5901440e88fde8cff420ea0f2.png)

`UserStatusAction` 保持不变。

## 7.2 在 schema.ts 中定义密码规则

打开 `src/modules/users/schema.ts`，在文件末尾增加：

```ts
// 密码规则
// 长度 8～32 位、四类字符至少包含三类：来自 CloudBase 官方文档
// 不能包含空白字符：本项目的约束
// 必须和云函数 adminUser 中的 validatePassword 保持一致
const PASSWORD_CATEGORY_PATTERNS = [
  /[a-z]/,
  /[A-Z]/,
  /[0-9]/,
  /[^A-Za-z0-9\s]/,
];

export const passwordSchema = z
  .string()
  .min(8, "密码长度必须在8～32位之间")
  .max(32, "密码长度必须在8～32位之间")
  .refine((value) => !/\s/.test(value), "密码不能包含空白字符")
  .refine(
    (value) =>
      PASSWORD_CATEGORY_PATTERNS.filter((pattern) =>
        pattern.test(value)
      ).length >= 3,
    "密码至少包含大写字母、小写字母、数字、特殊字符中的三类"
  );

// 重置密码表单：新密码 + 确认密码
export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "请再次输入新密码"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "两次输入的密码不一致",
  });

export type ResetPasswordValues = z.infer<
  typeof resetPasswordSchema
>;
```

这里有几个要点。

**1. 规则放在 schema.ts。**

这是第06篇确立的约定：校验规则统一放在模块的 `schema.ts`，不再另外新建 `password.ts`。

**2. 用数组加 filter 判断字符类别。**

四个正则分别检查小写字母、大写字母、数字和特殊字符。特殊字符被定义为“既不是字母、数字，也不是空白”的任何字符。

`filter(...).length >= 3` 得到满足的类别数量，不小于 3 就符合规则。

**3. 跨字段校验。**

两次密码是否一致，涉及两个字段，只能放在对象层面的 `refine()`。`path: ["confirmPassword"]` 让错误显示在确认密码的输入框下面。

## 7.3 修改 Service

打开 `src/modules/users/service.ts`。

先修改导入。从 `./schema` 的导入里增加 `passwordSchema`：

```ts
import {
  passwordSchema,
  userFormSchema,
  userIdSchema,
  userListQuerySchema,
  userUpdateSchema,
  type UserFormValues,
  type UserUpdateValues,
} from "./schema";
```

从 `./types` 的导入里，把 `ChangeUserStatusResult` 换成 `AdminUserActionResult`：

```ts
import type {
  AdminUserActionResult,
  UserDetail,
  UserListItem,
  UserListParams,
  UserListResult,
  UserStatusAction,
} from "./types";
```

然后把第08篇的 `changeUserStatus` 整个替换为：

```ts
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
```

把调用云函数的公共部分抽成 `callAdminUser`，以后新增管理员操作（分配角色等），只需要再加一个很薄的导出函数。


## 7.4 扩展通用表单组件

实时校验和提交按钮的控制，需要对第06篇的两个通用组件做两处小的扩展，扩展之后所有表单都能用。

**第一，FormInput 增加 onValueChange。**

打开 `src/components/common/form/FormInput.tsx`。

在 `FormInputProps` 里增加一个属性：

```ts
  onValueChange?: (value: string) => void;
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/39f40c69190740e6ad29abdbf0138ad9.png)

在 `FormInputProps` 里声明只是告诉调用方“可以传这个参数”，组件内部还必须把它从 props 里解构出来，否则会报 `Cannot find name 'onValueChange'`。

在函数参数的解构里增加 `onValueChange`：

```tsx
export default function FormInput<T extends FieldValues>({
  control,
  name,
  label,
  type = "text",
  placeholder,
  description,
  autoComplete,
  required = false,
  disabled = false,
  className,
  onValueChange,
}: FormInputProps<T>) {
```

然后在 `Input` 上增加 `onChange`，并且放在 `{...field}` 之后：

```tsx
          <Input
            {...field}
            id={name}
            type={type}
            value={(field.value as string | undefined) ?? ""}
            onChange={(event) => {
              field.onChange(event);
              onValueChange?.(event.target.value);
            }}
            placeholder={placeholder}
            autoComplete={autoComplete}
            disabled={disabled}
            aria-invalid={fieldState.invalid}
          />
```

`{...field}` 里已经包含了一个 `onChange`，用来把输入同步到 react-hook-form。后面再写 `onChange` 会覆盖它，所以必须在新的 `onChange` 里先手动调用 `field.onChange(event)`，再执行 `onValueChange`，否则输入框就无法更新表单值了。

它的用途是：某个字段的值变化时，除了更新表单状态，还可以通知外部做额外的事。后面“修改新密码后，重新校验确认密码”就用到它。

**第二，FormFooter 增加两个属性。**

打开 `src/components/common/form/FormFooter.tsx`，把它修改为：

```tsx
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";

type FormFooterProps = {
  submitting?: boolean;
  submitDisabled?: boolean;
  submitText?: string;
  submittingText?: string;
  onCancel?: () => void;
};

export default function FormFooter({
  submitting = false,
  submitDisabled = false,
  submitText = "保存",
  submittingText = "正在保存...",
  onCancel,
}: FormFooterProps) {
  return (
    <div className="flex justify-end gap-3 border-t pt-4">
      {onCancel && (
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </Button>
      )}

      <Button
        type="submit"
        disabled={submitting || submitDisabled}
      >
        <Save />

        {submitting ? submittingText : submitText}
      </Button>
    </div>
  );
}
```

- `submittingText`：不同表单可以自定义“提交中”的文字。
- `submitDisabled`：让表单在校验未通过时，提交按钮保持禁用。

原来的调用方不传这两个属性，行为完全不变。

## 7.5 添加 Dialog 组件

重置密码是一个带表单的弹窗，不是简单的确认。

第08篇的 `ConfirmDialog` 用的是 `AlertDialog`，它是给“确认类”弹窗用的：语义上要求用户必须明确选择，也不能点击外部区域关闭。表单弹窗应该用普通的 `Dialog`。

```bash
pnpm dlx shadcn@latest add dialog
```

## 7.6 创建 ResetPasswordDialog

新建：

```text
src/modules/users/components/ResetPasswordDialog.tsx
```

完整代码：

```tsx
import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { useForm } from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormInput from "@/components/common/form/FormInput";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  resetPasswordSchema,
  type ResetPasswordValues,
} from "@/modules/users/schema";

type ResetPasswordDialogProps = {
  open: boolean;
  userName: string;
  onOpenChange: (open: boolean) => void;
  // 提交新密码。失败时由调用方提示，并且保持弹窗打开
  onSubmit: (password: string) => Promise<void>;
};

export default function ResetPasswordDialog({
  open,
  userName,
  onOpenChange,
  onSubmit,
}: ResetPasswordDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(password: string) {
    setSubmitting(true);

    try {
      await onSubmit(password);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // 提交期间不允许关闭
        if (!submitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>重置用户密码</DialogTitle>

          <DialogDescription>
            正在重置用户「{userName}」的登录密码。设置完成后，
            请通过安全的方式把新密码告知用户，并提醒用户尽快修改。
          </DialogDescription>
        </DialogHeader>

        {/* 只在弹窗打开时才渲染表单，每次打开都是全新的表单 */}
        {open && (
          <ResetPasswordForm
            onSubmit={handleSubmit}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (password: string) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    // 每次输入都实时校验
    mode: "onChange",
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={form.handleSubmit((values) =>
        onSubmit(values.password)
      )}
    >
      <div className="space-y-4">
        <FormInput
          control={form.control}
          name="password"
          label="新密码"
          type="password"
          required
          autoComplete="new-password"
          placeholder="请输入新密码"
          description="8～32位，至少包含大写字母、小写字母、数字、特殊字符中的三类，不能包含空白字符。"
          onValueChange={() => {
            // 修改新密码后，重新校验确认密码是否一致
            if (form.getValues("confirmPassword")) {
              void form.trigger("confirmPassword");
            }
          }}
        />

        <FormInput
          control={form.control}
          name="confirmPassword"
          label="确认新密码"
          type="password"
          required
          autoComplete="new-password"
          placeholder="请再次输入新密码"
        />
      </div>

      <FormFooter
        submitting={form.formState.isSubmitting}
        submitDisabled={!form.formState.isValid}
        submitText="确认重置"
        submittingText="正在重置..."
        onCancel={onCancel}
      />
    </form>
  );
}
```

和上一版手写的弹窗相比，有几点不同。

**1. 复用了第06篇的表单体系。**

字段用 `FormInput`，校验用 Zod 加 `zodResolver`，错误提示的结构和样式由 `Field` 组件统一提供。不再有手写的 `label` 和一堆红色文字。

**2. 实时校验。**

`mode: "onChange"` 让每次输入都触发校验。规则说明放在 `description` 里，常驻显示；违反规则时，错误提示显示在输入框下面。

**3. 提交按钮在校验通过前保持禁用。**

```tsx
submitDisabled={!form.formState.isValid}
```

`isValid` 表示整个表单当前是否通过校验。新密码符合规则、两次密码一致之后，按钮才可以点击。

**4. 修改新密码后，确认密码的错误要刷新。**

React Hook Form 在输入时，只更新当前字段的错误。用户先填了确认密码，再回头改新密码，两次密码已经不一致了，但确认密码上的错误提示不会自动更新。

所以通过 `onValueChange`，在新密码变化时，手动调用 `form.trigger("confirmPassword")` 重新校验确认密码。

**5. 弹窗状态自动重置。**

```tsx
{open && <ResetPasswordForm ... />}
```

表单只在弹窗打开时渲染。关闭时卸载，下次打开就是一份全新的表单，输入的密码不会残留。不需要再用 `useEffect` 监听 `open` 去清空状态。

**6. 用 form 包裹，支持回车提交。**

输入完确认密码后，直接按回车就能提交。

## 7.7 创建 UserRowActions

用户列表的操作列，现在有编辑、启用、禁用、重置密码、复制邮箱，其中启用、禁用有确认流程，重置密码有弹窗流程。如果全部写在用户列表页面里，页面会同时管理列表加载、两套确认流程，以及它们各自的加载状态，越来越臃肿。

把每一行的操作抽成一个独立组件，各自管理自己的弹窗和状态。

新建：

```text
src/modules/users/components/UserRowActions.tsx
```

完整代码：

```tsx
import { useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import {
  Ban,
  CheckCircle2,
  KeyRound,
  Pencil,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { Button } from "@/components/ui/button";

import { BUSINESS_USER_STATUS } from "@/lib/business-user";

import ResetPasswordDialog from "@/modules/users/components/ResetPasswordDialog";

import {
  changeUserStatus,
  resetUserPassword,
} from "@/modules/users/service";

import type {
  UserListItem,
  UserStatusAction,
} from "@/modules/users/types";

type UserRowActionsProps = {
  user: UserListItem;
  // 用户状态等数据发生变化后，通知列表重新加载
  onChanged: () => void;
};

export default function UserRowActions({
  user,
  onChanged,
}: UserRowActionsProps) {
  const navigate = useNavigate();

  // 等待确认的状态操作
  const [statusAction, setStatusAction] =
    useState<UserStatusAction | null>(null);

  // 状态操作是否正在执行
  const [changing, setChanging] = useState(false);

  // 重置密码弹窗是否打开
  const [resetOpen, setResetOpen] = useState(false);

  const isDisable = statusAction === "disable";

  const isPending =
    user.status === BUSINESS_USER_STATUS.PENDING;

  async function handleConfirmStatus() {
    if (!statusAction) return;

    setChanging(true);

    try {
      const result = await changeUserStatus(
        user.id,
        statusAction
      );

      toast.success(result.message);

      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "操作失败"
      );
    } finally {
      setChanging(false);
      setStatusAction(null);
    }
  }

  async function handleResetPassword(password: string) {
    try {
      const result = await resetUserPassword(
        user.id,
        password
      );

      toast.success(result.message);

      // 成功后关闭弹窗；失败时保持打开，管理员可以重新提交
      setResetOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "密码重置失败"
      );
    }
  }

  function handleCopyEmail() {
    void navigator.clipboard.writeText(user.email).then(
      () => toast.success("邮箱已复制"),
      () => toast.error("复制失败，请检查浏览器权限")
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            navigate(`/admin/users/${user.id}/edit`)
          }
        >
          <Pencil />
          编辑
        </Button>

        {user.status === BUSINESS_USER_STATUS.ACTIVE && (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setStatusAction("disable")}
          >
            <Ban />
            {changing ? "处理中..." : "禁用"}
          </Button>
        )}

        {user.status === BUSINESS_USER_STATUS.DISABLED && (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setStatusAction("enable")}
          >
            <CheckCircle2 />
            {changing ? "处理中..." : "启用"}
          </Button>
        )}

        {isPending ? (
          <span className="px-2 text-xs text-muted-foreground">
            等待账号绑定
          </span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setResetOpen(true)}
          >
            <KeyRound />
            重置密码
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopyEmail}
        >
          复制邮箱
        </Button>
      </div>

      <ConfirmDialog
        open={statusAction !== null}
        title={isDisable ? "禁用用户" : "启用用户"}
        description={
          isDisable
            ? `确定要禁用用户「${user.name}」吗？禁用后，该用户将无法登录英语教学平台。`
            : `确定要启用用户「${user.name}」吗？启用后，该用户可以重新登录英语教学平台。`
        }
        confirmText={isDisable ? "确认禁用" : "确认启用"}
        destructive={isDisable}
        loading={changing}
        onOpenChange={(open) => {
          if (!open && !changing) {
            setStatusAction(null);
          }
        }}
        onConfirm={() => void handleConfirmStatus()}
      />

      <ResetPasswordDialog
        open={resetOpen}
        userName={user.name}
        onOpenChange={setResetOpen}
        onSubmit={handleResetPassword}
      />
    </>
  );
}
```

这里有几处说明。

**1. 每一行有自己的弹窗实例。**

每个 `UserRowActions` 管理自己的确认弹窗和重置密码弹窗。弹窗关闭时，内容不会渲染到页面上，所以多行并存不会有明显的开销。好处是页面不用再维护 `pendingAction`、`changingUserId`、`resetTarget` 这些“当前操作的是哪一行”的状态。

代价是同一时刻不同行的操作互不影响，不再是“一行操作时禁用所有行”。管理后台的操作频率下，这是合理的。

**2. 复制邮箱移到了这里。**

它只和当前行有关，不再需要放在页面里。

**3. 重置密码成功后不需要刷新列表。**

重置密码不改变列表里显示的任何数据，所以没有调用 `onChanged`。

**4. 待开通用户不显示重置密码。**

待开通用户没有绑定认证账号，没有可以重置的密码。

## 7.8 简化用户列表页面

打开 `src/pages/admin/users/UserListPage.tsx`，做以下修改。

**第一，删除不再需要的导入。**

- 从 `lucide-react` 的导入里删除 `Ban`、`CheckCircle2`、`Pencil`，只保留 `Plus`。
- 从 `@/modules/users/service` 的导入里删除 `changeUserStatus`，只保留 `getUserList`。
- 删除 `@/components/common/ConfirmDialog` 的导入。
- 从类型导入里删除 `UserStatusAction`，只保留 `UserListItem`。

**第二，增加导入。**

```tsx
import UserRowActions from "@/modules/users/components/UserRowActions";
```

**第三，删除第08篇增加的状态和方法。**

删除：

- 状态 `pendingAction`、`changingUserId`。
- 方法 `requestChangeStatus`、`handleConfirmChange`。
- 变量 `isDisableAction`。
- 方法 `handleCopyEmail`。
- 页面底部的 `<ConfirmDialog ... />`。

保留 `refreshKey` 和 `setRefreshKey`，它仍然用来通知列表重新加载。

**第四，重命名查询区域的“重置”方法。**

页面里原来有一个 `handleReset`，作用是清空筛选条件。现在操作列里有“重置密码”，两个“重置”容易混淆，把它重命名为 `handleClearFilters`，并同步修改“重置”按钮的 `onClick`。

**第五，替换操作列。**

把 `DataTable` 的 `actions` 属性替换成：

```tsx
actions={(row) => (
  <UserRowActions
    user={row}
    onChanged={() => setRefreshKey((value) => value + 1)}
  />
)}
```

修改之后，页面只剩下列表本身该做的事：查询条件、加载数据、分页，以及接收“某一行的数据变了，需要刷新”的通知。

以后客户、代理、学员等模块的操作列，都可以按同样的方式，抽成各自的 `XxxRowActions`。

# 八、验证功能

## 8.1 密码规则

前端表单和云函数的规则必须一致。每一项都要在两边测试：前端直接在弹窗里输入；云函数需要直接测试时，可以再临时加上第 6.1 节的代码，用控制台调用。

| 输入 | 预期结果 |
| --- | --- |
| `Abc@123`（7位） | 提示长度必须在8～32位之间 |
| `Abc@1234`（8位） | 通过 |
| `Abcdefghijklmnopqrstuvwxyz@12345`（32位） | 通过 |
| 在上一项末尾再加一位（33位） | 提示长度必须在8～32位之间 |
| `abcdef12`（只有小写和数字） | 提示至少包含三类字符 |
| `Abc@ 1234`（中间有空格） | 提示不能包含空白字符 |
| ` Abc@1234  `（末尾带空格，模拟粘贴） | 提示不能包含空白字符 |
| 空密码 | 前端提示必填，云函数返回“请输入新密码”，密码没有被修改 |

**用真实接口测试平台是否接受。**

下面这些情况，文档没有明确说明平台怎么处理。用测试用户通过云函数逐一尝试，并记录结果：

| 输入 | 观察 |
| --- | --- |
| `@Abc12345`（以特殊字符开头） | 平台是否接受 |
| `Abc~1234`、`Abc+1234`、`Abc.1234`、`Abc=1234` | 这些特殊字符平台是否接受 |
| `密码Abc123456`（含中文） | 平台是否接受 |

如果平台拒绝了前端放行的密码，云函数会返回“CloudBase 用户密码修改失败”，原因记录在云函数日志里。这时需要把对应的限制补进 `schema.ts` 和云函数的 `validatePassword`，并在文章里注明来源。

## 8.2 弹窗交互

- 点击“重置密码”，弹窗打开，两个输入框是空的。
- 新密码不符合规则时，输入框变红，错误提示显示在下面，提交按钮保持禁用。
- 确认密码和新密码不一致时，确认密码下方提示“两次输入的密码不一致”。
- 先填确认密码，再回头修改新密码，确认密码的错误提示会随之更新。
- 两次一致且符合规则时，提交按钮才可以点击。
- 在确认密码框里按回车，可以直接提交。
- 提交过程中，不能通过点击外部或关闭按钮关闭弹窗。
- 关闭后重新打开，上一次输入的密码没有残留。

## 8.3 重置之后能否登录

1. 管理员重置测试用户的密码。
2. 页面提示「用户密码重置成功」，弹窗关闭。
3. 用测试用户的新密码登录，应该成功；旧密码应该失败。

再补充一项：选择一个已经禁用的用户重置密码，预期密码修改成功，但该用户仍然不能登录。启用之后才能正常登录。

## 8.4 后端权限

| 测试场景 | 预期结果 |
| --- | --- |
| 管理员重置普通用户的密码 | 成功，并且有一条日志 |
| 管理员重置另一位管理员的密码 | 成功，并且有一条日志 |
| 管理员重置自己的密码 | 拒绝：不能通过管理后台重置自己的密码 |
| 普通用户调用云函数 | 拒绝：没有管理员操作权限 |
| 未登录调用云函数 | 拒绝 |
| 伪造不存在的业务用户 ID | 拒绝：目标用户不存在 |
| 用户没有绑定认证账号（pending） | 拒绝 |
| 直接调用云函数，传入不符合规则的密码 | 拒绝 |

普通用户和未登录的测试，需要再次临时使用第 6.1 节的方式，测完立刻删除临时代码。

## 8.5 日志和敏感信息

检查三个地方，确认没有出现明文密码：

1. **操作日志表。**

```sql
SELECT action, user_id, operator_auth_user_id, created_at
FROM public.user_operation_logs
WHERE action = 'reset_password'
ORDER BY created_at DESC
LIMIT 5;
```

这张表本来就没有密码相关的字段，主要确认记录了谁、对谁、什么时候。

2. **云函数日志。** 在控制台查看 `adminUser` 的日志，确认没有打印出请求参数。
3. **云函数调用记录。** 检查平台有没有把调用时传入的参数完整记录下来。如果有，需要评估这是否符合你的安全要求。

## 8.6 已登录用户被重置密码之后

这一项的结论文档里没有预设，需要你实际观察并记录。

用两个浏览器：浏览器 A 用测试用户登录并停留在后台页面，浏览器 B 用管理员账号重置这个用户的密码。

然后在浏览器 A 观察：

1. 刷新页面后，是否仍然保持登录。
2. 不刷新，继续操作，是否还能正常访问数据，持续多久。
3. 退出后，只能用新密码登录。

重置密码之后，用户之前签发的登录会话不一定立即失效。如果你的安全要求是“重置密码后必须立刻让旧会话失效”，需要在后续章节里单独解决。

## 8.7 回归：启用和禁用

合并云函数之后，第08篇的功能必须仍然正常：

- 禁用一个正常用户，业务状态和认证状态都变成禁用，日志表里多一条 `disable`。
- 启用它，多一条 `enable`。
- 管理员不能禁用自己。
- 不能禁用最后一个管理员（包括直接在 SQL 编辑器里修改，触发器会拒绝）。
- 待开通用户不显示启用、禁用和重置密码。

## 8.8 清理旧函数

全部验证通过之后，清理第08篇的旧函数：

1. 删除本地目录 `cloudfunctions/adminUserStatus`。
2. 删除线上的 `adminUserStatus` 函数。可以在控制台里删除，或者使用 CLI 的函数删除命令，具体命令以 `tcb fn --help` 的输出为准。
3. 再执行 `tcb fn list -e <环境ID>`，确认只剩 `adminUser`。
4. 最后在界面上再点击一次启用、禁用、重置密码，确认都正常。

# 总结

本篇完成了管理员重置用户密码的功能，同时整理了前面几篇积累下来的几个工程问题。

整个过程没有把密码写入业务数据库，而是通过服务端云函数调用 CloudBase Manager Node SDK，直接修改 CloudBase Auth 中的用户密码。

用户管理现在形成了清晰的分层：

| 层次 | 负责内容 |
| --- | --- |
| 用户列表页面 | 查询、分页、接收刷新通知 |
| UserRowActions | 每一行的操作和弹窗流程 |
| ResetPasswordDialog | 重置密码的表单（React Hook Form + Zod + Field） |
| Service | 参数校验、调用云函数 |
| 云函数 adminUser | 管理员身份验证、业务规则、调用管理端 SDK |
| 数据库触发器 | 守住“不能禁用最后一个管理员” |
| user\_operation\_logs | 记录谁对谁做了什么操作 |

本篇沉淀了几个可以复用的做法：

- **一个管理员云函数，按 action 分发。** 初始化、身份验证、管理员校验只有一份，新增操作只加分支。
- **敏感操作必须留日志，并且日志里没有敏感数据。**
- **规则的来源要标清楚。** 区分“官方文档说的”和“本项目自己约束的”，没有依据的限制不要写成平台规则。
- **先验证最关键的假设，再写界面。** 这次的假设是“`modifyUser` 修改的就是登录密码”。
- **操作列抽成 `XxxRowActions`。** 页面只负责列表，每一行的操作各自管理。
- **通用表单组件继续扩展。** `FormInput` 的 `onValueChange` 和 `FormFooter` 的 `submitDisabled`、`submittingText` 以后所有表单都可以用。

还有一个问题需要记住：

**管理员直接设置密码，意味着管理员知道用户的密码。**

本篇用日志和使用约定来补偿。更好的长期方案是让用户通过邮件自己重置密码，这会在后续的密码找回功能里解决。

到这里，用户管理的基础操作已经比较完整。下一步进入角色管理，逐步建立用户、角色、权限之间的关系，取代目前临时使用的 `is_admin` 标记，并统一解决已登录用户被禁用或被重置密码之后的数据访问问题。
