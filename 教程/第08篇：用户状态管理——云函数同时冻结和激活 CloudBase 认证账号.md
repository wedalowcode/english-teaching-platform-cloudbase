@[TOC](目录)

# 一、本篇目标

前面几篇已经完成了用户列表、用户新增和用户编辑。

但是，目前用户管理还有一个重要功能没有完成：用户状态管理。

在实际业务中，管理员可能因为用户离职、违规、暂停合作等原因，需要禁用某个用户；当用户恢复合作时，又需要重新启用账号。

这里有一个容易忽略的问题：

**用户状态不仅存在于业务用户表中，也存在于 CloudBase 身份认证系统中。**

如果我们只修改 `public.users.status`，用户虽然不能进入英语教学平台，但 CloudBase 认证账号本身仍然可能正常登录。

因此，本篇需要同时管理两个状态：

- 业务用户状态：控制用户在英语教学平台中的业务使用资格。
- CloudBase 认证状态：控制用户能否通过身份认证系统登录。

本篇完成后，我们将实现：

1. 用户列表增加启用和禁用操作，并使用确认对话框。
2. 根据用户当前状态显示不同的操作按钮。
3. 禁用用户时，冻结 CloudBase 认证账号。
4. 启用用户时，激活 CloudBase 认证账号。
5. 同步更新 PostgreSQL 中的业务用户状态。
6. 待开通用户不显示启用、禁用操作。
7. 通过云函数在服务端执行管理员操作，并用 CLI 部署。
8. 防止普通用户调用云函数禁用其他用户。
9. 禁止管理员禁用自己的账号。
10. 禁止禁用最后一个正常状态的管理员，并用数据库触发器守住这条规则。
11. 记录状态变更的操作日志。

本篇继续使用现有项目技术栈：

- Vite + React + TypeScript
- CloudBase JS SDK（浏览器端）
- CloudBase Node SDK 和 Manager Node SDK（云函数端）
- PostgreSQL
- CloudBase 云函数
- CloudBase CLI

本篇的目录变化如下：

```text
cloudbase/
└── migrations/
    ├── <时间戳>_protect_last_active_admin.sql     ← 新增
    └── <时间戳>_create_user_status_logs.sql         ← 新增

cloudfunctions/
└── adminUserStatus/                                ← 新增
    ├── index.js
    └── package.json

cloudbaserc.json                                    ← 新增

src/
├── components/
│   └── common/
│       └── ConfirmDialog.tsx                       ← 新增
├── modules/
│   └── users/
│       ├── types.ts                            ← 修改
│       └── service.ts                          ← 修改
└── pages/
    └── admin/
        └── users/
            └── UserListPage.tsx                ← 修改
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/b4f48af8c93e4dd79f6158ead296f172.png)

# 二、先理解两种用户状态

## 2.1 业务用户状态

当前项目在：

```text
src/lib/business-user.ts
```

已经定义了业务用户状态：

```ts
export const BUSINESS_USER_STATUS = {
  PENDING: "pending",
  ACTIVE: "active",
  DISABLED: "disabled",
} as const;
```

三个状态分别表示：

| 状态 | 含义 |
| --- | --- |
| pending | 已经建立业务档案，但尚未完成账号开通 |
| active | 正常使用 |
| disabled | 已经被管理员禁用 |

例如，管理员可以提前录入一名教师的信息，但教师还没有注册登录账号，此时业务用户状态就是 `pending`。

## 2.2 CloudBase 认证账号状态

CloudBase 身份认证系统也有自己的用户状态。

Manager Node SDK 提供了：

```ts
app.user.modifyUser()
```

通过 `userStatus` 参数修改用户状态（该接口从 Manager Node SDK 5.0.0 起提供）。

| 认证状态 | 含义 |
| --- | --- |
| ACTIVE | 激活 |
| BLOCKED | 封禁 |

冻结认证账号：

```ts
await app.user.modifyUser({
  uid: "用户UID",
  userStatus: "BLOCKED",
});
```

激活认证账号：

```ts
await app.user.modifyUser({
  uid: "用户UID",
  userStatus: "ACTIVE",
});
```

这里的 UID 是 CloudBase 身份认证系统中的用户 UID，不是业务用户表的 `id`。

在当前项目中，两者通过 `auth_user_id` 建立关联。

## 2.3 两种状态之间的关系

我们需要建立以下对应关系：

| 业务用户状态 | CloudBase 认证状态 | 业务含义 |
| --- | --- | --- |
| pending | 尚未绑定认证账号 | 等待用户注册和绑定 |
| active | ACTIVE | 正常使用 |
| disabled | BLOCKED | 已禁用 |

注意：`pending` 不代表认证账号被冻结。

待开通用户可能根本还没有注册 CloudBase 账号，因此没有可供管理端操作的 UID。

对于待开通用户，不应该显示启用或禁用认证账号的操作。

# 三、为什么需要 CloudBase 云函数？

第07篇结尾留下了一个决策：`status` 字段目前没有任何写权限，启用、禁用用户应该怎么实现？

有三种可能的方案：

| 方案 | 能否满足本篇需求 |
| --- | --- |
| 给 `status` 开放列级 `UPDATE` 权限，浏览器直接修改 | 不能：只能改业务表，改不了认证账号。而且“不能禁用自己”“不能禁用最后一个管理员”这类规则很难只靠列权限表达 |
| 写一个 PostgreSQL RPC 函数 | 不能：`auth` Schema 由平台管理，控制台里只读，用 SQL 或 RPC 改不了认证账号状态 |
| CloudBase 云函数 + Manager Node SDK | 可以：管理端 SDK 提供了修改认证账号状态的接口，也能执行 SQL |

关键原因是第二行：冻结认证账号必须调用管理端接口，这就决定了我们必须在服务端执行。

## 3.1 前端 SDK 的能力边界

当前项目的浏览器端使用：

```text
@cloudbase/js-sdk
```

它负责用户登录、获取登录状态、访问 PostgreSQL、调用云函数。

而管理其他用户的认证状态，属于管理员操作，需要管理端 SDK：

```text
@cloudbase/manager-node
```

这个 SDK 使用管理员权限，不能放在浏览器中。

如果把管理员密钥放进 Vite 项目的环境变量，最终会被打包到前端资源中，任何人都可能通过浏览器开发者工具获取。

因此，管理员操作必须放在服务端。

## 3.2 本篇的整体架构

本篇增加一个 CloudBase 云函数 `adminUserStatus`，负责执行用户状态管理。

```text
管理员打开用户管理页面
        ↓
点击启用或禁用，确认对话框
        ↓
前端调用 adminUserStatus 云函数
        ↓
云函数获取真实调用者 UID
        ↓
查询 public.users，验证调用者是否为正常状态的管理员
        ↓
查询目标用户及其认证账号
        ↓
调用 Manager Node SDK，冻结或激活认证账号
        ↓
条件更新 public.users.status
        ↓
写入操作日志，返回结果
        ↓
前端刷新用户列表
```

云函数承担两个职责：

1. 验证管理员身份，避免普通用户执行管理员操作。
2. 同时修改 CloudBase 认证状态和业务用户状态。

## 3.3 为什么需要处理两个系统的失败？

认证系统和业务数据库不是同一个数据库事务。

例如：

1. CloudBase 认证账号冻结成功。
2. PostgreSQL 更新业务状态时发生错误。

此时就会出现：

```text
认证账号：BLOCKED
业务用户：active
```

两个状态不一致。

因此，我们采用补偿处理：

1. 先记录原来的认证账号状态。
2. 修改认证账号状态。
3. 条件更新业务用户状态。
4. 如果业务状态更新失败，尝试把认证账号恢复到原来的状态。
5. 如果恢复也失败，记录错误，并提示管理员人工核对。

这不是跨系统的原子事务，但比简单地连续调用两个接口更加可靠。

# 四、准备数据库：用触发器守住“最后一个管理员”

## 4.1 为什么不能只在云函数里检查？

如果一个系统只有一名管理员，管理员又把自己的账号禁用了，那么系统就没有人可以继续管理用户。

所以需要“不能禁用最后一个正常管理员”这条规则。

最直观的做法是在云函数里先查询有效管理员的数量，大于 1 才允许禁用。

但这是“先查再改”，存在并发问题：

```text
管理员 A：查询到有 2 名有效管理员，允许禁用 B
管理员 B：查询到有 2 名有效管理员，允许禁用 A
        ↓
两个操作都通过检查，最后系统一个管理员都没有
```

这类“永远不能被破坏的业务规则”，更适合放在数据库里，用触发器守住。这样无论从云函数、SQL 编辑器还是以后的其他路径修改，规则都会生效。

云函数里仍然保留检查，用来给管理员一个友好的提示。真正的保证来自数据库。

## 4.2 创建迁移文件

使用 CLI 生成迁移文件（需要 CloudBase CLI 3.7.0 或更高版本，可以用 `tcb -v` 检查）：

```bash
tcb db pg migration new protect_last_active_admin
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/290316f0f623447e9a6d8a2773f3b5d1.png)

它会在 `cloudbase/migrations/` 下生成带时间戳的空文件，例如：

```text
cloudbase/migrations/20261203100000_protect_last_active_admin.sql
```

写入：

```sql
CREATE OR REPLACE FUNCTION public.protect_last_active_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 只处理“有效管理员”被取消管理员标记，或者不再是 active 的情况
  IF OLD.is_admin IS TRUE
     AND OLD.status = 'active'
     AND (
       NEW.is_admin IS NOT TRUE
       OR NEW.status <> 'active'
     ) THEN

    -- 锁定所有有效管理员的记录，让并发的操作排队执行
    PERFORM 1
    FROM public.users
    WHERE is_admin IS TRUE
      AND status = 'active'
    ORDER BY id
    FOR UPDATE;

    -- 锁定之后，再确认是否还有其他有效管理员
    IF NOT EXISTS (
      SELECT 1
      FROM public.users
      WHERE is_admin IS TRUE
        AND status = 'active'
        AND id <> OLD.id
    ) THEN
      RAISE EXCEPTION 'LAST_ACTIVE_ADMIN';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_protect_last_active_admin
BEFORE UPDATE OF status, is_admin ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_active_admin();
```

## 4.3 理解这个触发器

**触发条件。**

```sql
BEFORE UPDATE OF status, is_admin
```

只有 `status` 或 `is_admin` 被修改时才会触发，编辑姓名、手机号不受影响。

**判断条件。**

被修改的记录原来是有效管理员，并且修改后不再是（要么取消了管理员标记，要么状态不再是 `active`）。

**锁定。**

```sql
PERFORM 1
FROM public.users
WHERE is_admin IS TRUE AND status = 'active'
ORDER BY id
FOR UPDATE;
```

这一步是防止并发的关键。两个管理员同时互相禁用时，两个操作都要先锁定所有有效管理员的记录，后到的操作会等待前一个操作结束。前一个操作提交后，后一个操作再检查“是否还有其他有效管理员”，就会发现没有了，从而拒绝。

`ORDER BY id` 让所有操作按同样的顺序加锁，减少互相等待造成死锁的机会。

**异常信息。**

```sql
RAISE EXCEPTION 'LAST_ACTIVE_ADMIN';
```

云函数会检测错误信息中的 `LAST_ACTIVE_ADMIN`，把它转换成用户能理解的提示。

## 4.4 创建状态变更日志表

第07篇结尾提到，状态变更最好留下操作记录。本篇先建一张最小的日志表，由云函数写入，查看页面留到后面再做。

```bash
tcb db pg migration new create_user_status_logs
```

写入：

```sql
CREATE TABLE public.user_status_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 被操作的业务用户
  user_id UUID NOT NULL,

  -- 执行操作的管理员（认证账号 ID）
  operator_auth_user_id VARCHAR(64) NOT NULL,

  action VARCHAR(20) NOT NULL
    CHECK (action IN ('enable', 'disable')),

  from_status public.business_user_status NOT NULL,

  to_status public.business_user_status NOT NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX user_status_logs_user_id_idx
ON public.user_status_logs (user_id, created_at DESC);

-- 开启 RLS，并且不给浏览器端角色任何权限
-- 日志只由云函数写入
ALTER TABLE public.user_status_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_status_logs
FROM anon, authenticated;
```

这里没有给 `user_id` 设置外键，让日志在用户记录被清理后仍然保留。

## 4.5 执行迁移

先预览：

```bash
tcb db pg migration up -e <环境ID> --dry-run
```

确认执行计划中包含这两个新文件，再正式执行：

```bash
tcb db pg migration up -e <环境ID>
```

执行完成后查看状态：

```bash
tcb db pg migration list -e <环境ID>
```

# 五、编写云函数

## 5.1 创建云函数目录

在项目根目录下新建：

```text
cloudfunctions/
└── adminUserStatus/
    ├── index.js
    └── package.json
```

注意，这个目录与 `src` 平级。

它不是 React 页面代码，也不参与 Vite 前端打包。

## 5.2 创建 package.json 并安装依赖

在 `cloudfunctions/adminUserStatus/` 下新建 `package.json`：

```json
{
  "name": "adminUserStatus",
  "version": "1.0.0",
  "private": true,
  "main": "index.js"
}
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/830854830a2e4a249a121e6664bb4d64.png)

进入函数目录，安装两个依赖：

```bash
cd cloudfunctions/adminUserStatus

npm install @cloudbase/node-sdk @cloudbase/manager-node
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/af8d3ed2d38e4b62b805e96bde3cf55b.png)

这里不写死版本号，让 npm 安装当前最新版。安装完成后检查 `package.json`，确认 `@cloudbase/manager-node` 的版本不低于 5.4.0。用户管理接口从 5.0.0 起提供，`executePGSql()` 从 5.4.0 起提供。

两个 SDK 各自负责：

| SDK | 用途 |
| --- | --- |
| `@cloudbase/node-sdk` | 按官方云函数示例，获取当前调用者的身份 |
| `@cloudbase/manager-node` | 查询和修改 CloudBase 用户、执行 PostgreSQL SQL |

然后在项目的 `.gitignore` 里确认忽略函数依赖目录：

```text
cloudfunctions/**/node_modules
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/d98db721d16e48d4b07f7eadb453cec3.png)

部署时由云端根据 `package.json` 安装依赖，不需要上传本地的 `node_modules`。

## 5.3 初始化 SDK

打开 `cloudfunctions/adminUserStatus/index.js`，写入：

```js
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
```

这里初始化了两个不同的实例：

`nodeApp` 用来获取当前请求用户的身份。

`getManager()` 返回管理端 SDK，用来执行管理员操作。

注意：

```js
CloudBase.init({
  envId: ENV_ID,
});
```

这里没有填写 `secretId` 和 `secretKey`。云函数运行环境提供了运行凭证，不要把腾讯云密钥写进这个文件。

环境 ID 不是密钥，可以作为函数的环境变量配置，部署时的写法见第六节。

## 5.4 异常类型和 SQL 辅助方法

继续在 `index.js` 中增加：

```js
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
```

**1. BusinessError**

后面遇到业务规则不允许的操作时，就抛出这个异常。例如当前用户不是管理员、目标用户不存在、禁止禁用最后一个管理员。

这样可以区分“可以告诉管理员的业务错误”和“不应该暴露细节的程序错误”。

**2. sqlLiteral**

SQL 语句不能直接拼接不可信的字符串。如果字符串中出现单引号，需要转义。

需要特别说明的是：`executePGSql` 默认使用具有超级用户权限、并且绕过 RLS 的角色执行 SQL。这意味着这里拼接的每一个值，都必须来自校验过的参数。后面用户 ID 会先用 `UUID_PATTERN` 校验，再参与 SQL。

**3. queryRows**

`executePGSql()` 返回的 `Rows` 是一个字符串数组，每一行是一个 JSON 字符串，反序列化后得到这一行各列的值。官方说明里，每列的值要么是 `null`，要么是该列值的**字符串表示形式**。

这一点很重要：布尔值的原始文本形式可能是 `t` 和 `f`，不是 `true` 和 `false`。所以后面的代码不在 JavaScript 里解析布尔值，而是让 SQL 自己判断，只返回计数或者明确转换成文本的结果。

## 5.5 获取当前调用者身份

```js
async function getOperatorUid() {
  const { uid } = await nodeApp.auth().getUserInfo();

  if (!uid) {
    throw new BusinessError("当前请求没有有效的登录身份");
  }

  return uid;
}
```

这是 CloudBase Node SDK 在云函数中读取调用者身份的官方写法，返回信息中包含 `uid`、`openId`、`appId` 和 `customUserId`。

这里不从前端接收管理员 UID，也不从 `event` 中接收管理员身份。这样，调用者就不能通过修改请求参数伪造管理员身份。

需要特别注意两件事，都会在验证阶段实际检查：

- 未登录调用云函数时，`uid` 为空，应该被拒绝。
- 这里得到的 `uid`，必须和 `public.users.auth_user_id` 是同一个值（即 `auth.users.sub`）。如果不一致，下面的管理员验证永远查不到人。

## 5.6 验证调用者是有效管理员

```js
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
```

这里的 SQL 查询的是业务用户表，条件是：

```text
auth_user_id = 当前调用者 UID
status = active
is_admin = true
```

三个条件都满足，才是有效管理员。

注意我们没有把 `is_admin` 查出来再在 JavaScript 里判断 `true` 还是 `"t"`，而是直接让数据库判断条件，只返回符合条件的记录数。这样不依赖布尔值的文本形式。

这里特别注意：`RequireAuth` 只能证明用户已经登录，不能证明用户是管理员。真正的管理员权限必须在服务端再次验证。

## 5.7 查询目标业务用户

```js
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
```

这里使用的是业务用户表中的 `auth_user_id`，而不是 `id`，因为 CloudBase 用户管理接口要求传入认证系统的 UID。

所有返回的字段都显式转换成了文本（`::text`），布尔值写成 `(is_admin IS TRUE)::text`，PostgreSQL 把布尔值转成文本时得到的是 `true` 或 `false`，不再是 `t` 和 `f`。

## 5.8 查询 CloudBase 认证账号

```js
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
```

`describeUserList()` 支持通过 `uidList` 按用户 UID 精确查询，返回信息中包含 `Uid` 和 `UserStatus`。

我们需要保存这个原始状态。因为后续如果业务数据更新失败，需要把认证账号恢复到原来的状态，而不是简单地假设它之前一定是激活状态。

## 5.9 检查最后一个管理员和写入日志

```js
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
```

`checkLastAdmin` 的作用是在真正修改认证账号之前，尽早给管理员一个清楚的提示，避免先冻结认证账号、再被数据库拒绝、再回滚。它并不能防止并发问题，并发的保证来自 4.2 节的触发器。

日志写入采用“尽力而为”的策略：失败只记录到云函数日志，不影响已经完成的状态变更。

## 5.10 实现启用和禁用

把前面的方法组合起来，完成核心业务逻辑：

```js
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
```

这段代码是本篇最核心的部分。

有四个值得重点理解。

**第一，先验证操作者。**

前端即使隐藏了禁用按钮，也不能阻止用户自己构造请求。所以权限判断必须放在云函数内部。

**第二，先修改认证账号，再更新业务状态。**

认证账号状态修改成功后，再更新 `public.users.status`。如果业务数据库更新失败，就尝试恢复认证账号原状态。

**第三，更新业务状态时增加原状态条件。**

```sql
WHERE id = 目标用户ID
  AND status = 原业务状态
```

这是为了避免更新过程中，用户状态已经被其他管理员修改，却仍然覆盖新的状态。条件没有命中时抛出的是 `BusinessError`，管理员能看到“请刷新列表后重试”的提示。

**第四，转换数据库拒绝的错误。**

如果禁用最后一个管理员的操作绕过了第 7 步的检查，比如并发操作，数据库触发器会拒绝这次更新。云函数先把认证账号恢复到原状态，再把数据库的报错转换成管理员能理解的提示。

## 5.11 完成云函数入口

最后，在 `index.js` 中增加入口：

```js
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
```

至此，云函数代码已经完整。

整个 `index.js` 文件由以下部分组成：

1. SDK 初始化。
2. 异常类型和 SQL 辅助方法。
3. 当前操作者身份获取。
4. 管理员身份验证。
5. 目标用户查询。
6. 认证用户查询。
7. 最后一个管理员检查和日志写入。
8. 状态修改和补偿处理。
9. 云函数入口。

# 六、使用 CLI 部署云函数

整个系列的数据库变更都用 CLI 加迁移管理，云函数也一样用 CLI 部署，这样部署过程可以重复，也可以进入 Git。

## 6.1 创建 cloudbaserc.json

在项目根目录新建：

```text
cloudbaserc.json
```

写入：

```json
{
  "envId": "你的环境ID",
  "functionRoot": "./cloudfunctions",
  "functions": [
    {
      "name": "adminUserStatus",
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
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/a695b92dc64b4c5583208bcdd067cde5.png)

几个字段的含义：

| 字段 | 作用 |
| --- | --- |
| `envId` | CLI 部署的目标环境 |
| `functionRoot` | 云函数代码所在目录。默认是 `functions`，我们用的是 `cloudfunctions`，所以需要指定 |
| `runtime` | 云函数的 Node.js 运行时。这里的写法参考官方文档的示例，如果部署时提示运行时不支持，请换成控制台当前支持的 Node.js 版本 |
| `installDependency` | 为 `true` 时，由云端根据 `package.json` 安装依赖 |
| `envVariables` | 函数的环境变量。`CLOUDBASE_ENV_ID` 就是第 5.3 节里 `getManager()` 读取的环境 ID |

环境 ID 不是密钥，写进配置文件没有问题。但不要把腾讯云的 SecretId、SecretKey 写进这个文件，更不要放进 Vite 前端的环境变量。

另外需要注意：如果你使用的 CLI 版本低于 2.12.0，`cloudbaserc.json` 里的环境变量会完全覆盖线上已经配置的环境变量。所以要把函数需要的环境变量都写在这个文件里，不要在控制台里另外手动添加。

## 6.2 部署

在项目根目录执行：

```bash
tcb fn deploy adminUserStatus -e <环境ID>
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/a6d507232f2d4b799326466598afb75e.png)

如果云端已经存在同名函数，CLI 会提示是否覆盖。需要覆盖时可以加 `--force`，注意它会同时覆盖函数的配置和触发器。

部署完成后，查看函数列表：

```bash
tcb fn list -e <环境ID>
```

## 6.3 云函数的调用权限

当前项目使用的是 PostgreSQL 模式。云函数允许谁来调用、怎么鉴权，请以控制台当前的配置界面和官方文档为准，本文不对具体的配置步骤做断言。

不过有一条原则不依赖任何配置：

**登录用户不等于管理员。**

无论调用权限怎么配置，函数内部的 `verifyOperator()` 才是最终防线。验证阶段，我们会实测“未登录调用”和“普通用户调用”都会被拒绝，而不是假设配置一定生效。

# 七、前端增加用户状态管理 Service

云函数已经完成，现在回到 React 项目。

前端只负责传递：

- 目标用户 ID。
- 操作类型。

它不负责修改认证账号状态，也不直接修改业务用户状态。

## 7.1 定义操作类型

打开：

```text
src/modules/users/types.ts
```

在文件末尾增加：

```ts
export type UserStatusAction = "enable" | "disable";

export type ChangeUserStatusResult = {
  success: boolean;
  status: BusinessUserStatus;
  message: string;
};
```

`UserStatusAction` 表示两种允许的操作：

- `enable`：启用。
- `disable`：禁用。

## 7.2 在 Service 中调用云函数

打开：

```text
src/modules/users/service.ts
```

把对 `./types` 的导入修改为：

```ts
import type {
  ChangeUserStatusResult,
  UserDetail,
  UserListItem,
  UserListParams,
  UserListResult,
  UserStatusAction,
} from "./types";
```

在文件末尾增加：

```ts
/**
 * 启用或禁用用户
 */
export async function changeUserStatus(
  id: string,
  action: UserStatusAction
): Promise<ChangeUserStatusResult> {
  // 校验用户 ID
  const userId = userIdSchema.parse(id);

  // 调用 CloudBase 云函数
  const response = await cloudbase.callFunction({
    name: "adminUserStatus",
    data: {
      userId,
      action,
    },
  });

  const result = response.result as
    | ChangeUserStatusResult
    | undefined;

  if (!result?.success) {
    throw new Error(
      result?.message || "用户状态操作失败"
    );
  }

  return result;
}
```

这里使用：

```ts
cloudbase.callFunction()
```

调用 CloudBase 云函数。函数名称必须和部署时的名称一致：`adminUserStatus`。

请求参数：

```ts
{
  userId: "目标用户ID",
  action: "disable"
}
```

云函数返回：

```ts
{
  success: true,
  status: "disabled",
  message: "用户已禁用"
}
```

Service 收到返回结果后，如果 `success` 不是 `true`，就抛出异常，由页面负责显示错误提示。

这样，页面不需要知道 Manager Node SDK 的存在。

# 八、增加确认对话框，修改用户列表

## 8.1 为什么不用 window.confirm？

启用、禁用都是需要二次确认的操作。浏览器自带的 `window.confirm()` 样式无法定制，也和整个后台的界面风格不一致。

以后删除数据、重置密码等操作也都需要确认。所以我们和前面的表格、表单一样，封装一个通用的确认对话框，之后直接复用。

添加 shadcn/ui 的 AlertDialog 组件：

```bash
pnpm dlx shadcn@latest add alert-dialog
```

## 8.2 封装 ConfirmDialog

新建：

```text
src/components/common/ConfirmDialog.tsx
```

完整代码：

```tsx
import { Button } from "@/components/ui/button";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmText?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
};

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmText = "确定",
  destructive = false,
  loading = false,
  onConfirm,
  onOpenChange,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>

          <AlertDialogDescription>
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>

          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? "处理中..." : confirmText}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
```

这里有两点设计。

**第一，由父组件控制打开和关闭。**

`open` 和 `onOpenChange` 都由使用者传入。确认之后需要等云函数执行完，才关闭对话框，而不是点击确定的瞬间就关闭。

**第二，底部的两个按钮用普通 `Button`，而不是 `AlertDialogAction` 和 `AlertDialogCancel`。**

后者在点击时会立刻关闭对话框。而我们需要让对话框在异步操作期间保持打开，并显示“处理中...”，操作结束后由页面自己关闭。

## 8.3 修改用户列表页面的导入

打开：

```text
src/pages/admin/users/UserListPage.tsx
```

图标导入修改为：

```ts
import {
  Ban,
  CheckCircle2,
  Pencil,
  Plus,
} from "lucide-react";
```

Service 导入修改为：

```ts
import {
  changeUserStatus,
  getUserList,
} from "@/modules/users/service";
```

类型导入合并为：

```ts
import type {
  UserListItem,
  UserStatusAction,
} from "@/modules/users/types";
```

再增加对话框导入：

```ts
import ConfirmDialog from "@/components/common/ConfirmDialog";
```

## 8.4 增加状态

在组件内部，找到原来的：

```ts
const [loading, setLoading] = useState(false);
```

在下面增加：

```ts
// 等待确认的状态操作
const [pendingAction, setPendingAction] = useState<{
  user: UserListItem;
  action: UserStatusAction;
} | null>(null);

// 当前正在执行状态操作的用户 ID
const [changingUserId, setChangingUserId] =
  useState<string | null>(null);

// 操作完成后通过改变该值重新加载列表
const [refreshKey, setRefreshKey] = useState(0);
```

- `pendingAction`：用户点击了启用或禁用，但还没有确认。对话框根据它显示内容。
- `changingUserId`：正在执行操作的用户，用来禁用按钮、防止重复提交。
- `refreshKey`：操作完成后通过改变它，通知列表重新加载。

## 8.5 修改列表加载依赖

找到原来的 `useEffect`，把依赖数组修改为：

```ts
[
  searchKeyword,
  searchStatus,
  page,
  pageSize,
  refreshKey,
]
```

查询逻辑本身不需要改变，只是增加了一个重新加载的触发条件。

## 8.6 增加操作方法

在 `UserListPage` 组件中增加：

```ts
// 点击启用或禁用，先打开确认对话框
function requestChangeStatus(
  user: UserListItem,
  action: UserStatusAction
) {
  setPendingAction({ user, action });
}

// 确认之后执行
async function handleConfirmChange() {
  if (!pendingAction) return;

  const { user, action } = pendingAction;

  setChangingUserId(user.id);

  try {
    const result = await changeUserStatus(user.id, action);

    toast.success(result.message);

    // 操作成功后重新加载列表
    setRefreshKey((value) => value + 1);
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : action === "disable"
          ? "禁用用户失败"
          : "启用用户失败"
    );
  } finally {
    setChangingUserId(null);
    setPendingAction(null);
  }
}

const isDisableAction = pendingAction?.action === "disable";
```

`isDisableAction` 写在组件函数体里，用于下面对话框的文字和样式。

## 8.7 修改操作列

找到原来的 `actions` 属性，替换为：

```tsx
actions={(row) => (
  <div className="flex items-center justify-end gap-1">
    <Button
      variant="ghost"
      size="sm"
      onClick={() =>
        navigate(`/admin/users/${row.id}/edit`)
      }
    >
      <Pencil />
      编辑
    </Button>

    {row.status === BUSINESS_USER_STATUS.ACTIVE && (
      <Button
        variant="ghost"
        size="sm"
        disabled={changingUserId !== null}
        onClick={() =>
          requestChangeStatus(row, "disable")
        }
      >
        <Ban />
        {changingUserId === row.id
          ? "处理中..."
          : "禁用"}
      </Button>
    )}

    {row.status === BUSINESS_USER_STATUS.DISABLED && (
      <Button
        variant="ghost"
        size="sm"
        disabled={changingUserId !== null}
        onClick={() =>
          requestChangeStatus(row, "enable")
        }
      >
        <CheckCircle2 />
        {changingUserId === row.id
          ? "处理中..."
          : "启用"}
      </Button>
    )}

    {row.status === BUSINESS_USER_STATUS.PENDING && (
      <span className="px-2 text-xs text-muted-foreground">
        等待账号绑定
      </span>
    )}

    <Button
      variant="ghost"
      size="sm"
      onClick={() => handleCopyEmail(row.email)}
    >
      复制邮箱
    </Button>
  </div>
)}
```

现在用户列表会根据状态显示不同的操作：

| 用户状态 | 显示的操作 |
| --- | --- |
| pending | 编辑、等待账号绑定、复制邮箱 |
| active | 编辑、禁用、复制邮箱 |
| disabled | 编辑、启用、复制邮箱 |

正在执行操作的那一行，按钮会显示“处理中...”，其他行的按钮同时被禁用，防止重复提交。

## 8.8 增加确认对话框

在组件返回的最外层 `div` 里，`DataTable` 的后面增加：

```tsx
<ConfirmDialog
  open={pendingAction !== null}
  title={isDisableAction ? "禁用用户" : "启用用户"}
  description={
    pendingAction
      ? isDisableAction
        ? `确定要禁用用户「${pendingAction.user.name}」吗？禁用后，该用户将无法登录英语教学平台。`
        : `确定要启用用户「${pendingAction.user.name}」吗？启用后，该用户可以重新登录英语教学平台。`
      : ""
  }
  confirmText={isDisableAction ? "确认禁用" : "确认启用"}
  destructive={isDisableAction}
  loading={changingUserId !== null}
  onOpenChange={(open) => {
    // 操作执行期间，不允许关闭对话框
    if (!open && changingUserId === null) {
      setPendingAction(null);
    }
  }}
  onConfirm={() => void handleConfirmChange()}
/>
```

这里把前端展示和业务操作分开了：对话框只负责展示文字和按钮，真正的执行在 `handleConfirmChange` 里。

还要提醒一点：这里没有让前端直接修改状态，而是调用云函数。即使用户自己构造请求，云函数仍然会重新验证管理员身份。

# 九、数据库权限为什么不需要开放 status 更新？

这是本篇需要特别理解的地方。

在第07篇，我们给管理员开放了：

```sql
GRANT UPDATE (name, phone)
ON TABLE public.users
TO authenticated;
```

也就是说，浏览器端的登录用户只能通过现有的列级权限修改 `name` 和 `phone`。

并没有开放：

- `status`
- `is_admin`
- `auth_user_id`

本篇没有必要再给浏览器端开放 `status` 的更新权限。

因为业务状态的修改是在云函数中，通过 `manager.database.executePGSql()` 执行的。这是 Manager Node SDK 的 PostgreSQL 管理接口，默认以具备超级用户权限、并且绕过 RLS 的角色执行，而不是当前浏览器用户的 `authenticated` 权限。

所以需要明确区分：

| 操作 | 执行位置 | 权限 |
| --- | --- | --- |
| 修改姓名、手机号 | 浏览器 JS SDK | authenticated + 列权限 + RLS |
| 修改用户状态 | 云函数 | 服务端管理权限 |
| 冻结认证账号 | 云函数 | Manager Node SDK |

**不要为了让状态管理功能正常工作，就给所有登录用户开放 `status` 字段的更新权限。**

也正因为这里使用的是高权限接口，才要格外注意：

- 管理员验证不可省略。
- 拼进 SQL 的每一个值，都必须来自校验过的参数。
- 业务规则（比如“不能禁用最后一个管理员”）要尽量放进数据库触发器，不要只靠云函数里的判断。

# 十、验证用户状态管理

完成代码后，需要分别验证业务状态、认证状态和各种拒绝的场景。

## 10.1 检查云函数部署

执行：

```bash
tcb fn list -e <环境ID>
```

确认：

- 函数 `adminUserStatus` 已经存在。
- 环境变量 `CLOUDBASE_ENV_ID` 已经配置。
- 云端已经根据 `package.json` 安装了依赖。

再确认迁移已经执行：

```bash
tcb db pg migration list -e <环境ID>
```

## 10.2 验证调用者身份和业务档案对应

这是整个功能的基础，必须最先验证。

临时在 `getOperatorUid()` 里，返回之前增加一行日志：

```js
console.log("operatorUid", uid);
```

重新部署后，用管理员账号在用户列表执行一次任意操作，然后到云函数日志里查看打印出的 `uid`。

再到 SQL 编辑器查询：

```sql
SELECT name, email, auth_user_id
FROM public.users
WHERE is_admin IS TRUE;
```

预期：日志里的 `uid`，和你的管理员账号的 `auth_user_id` 完全一致。

如果不一致，管理员验证会一直提示“没有管理员操作权限”，需要先弄清楚两者的对应关系，再继续后面的步骤。

确认后，删除这行日志并重新部署。

## 10.3 检查用户列表

使用管理员账号登录，打开：

```text
/admin/users
```

检查不同状态用户的操作按钮：

| 用户状态 | 预期显示 |
| --- | --- |
| pending | 不显示启用和禁用，显示“等待账号绑定” |
| active | 显示禁用 |
| disabled | 显示启用 |

## 10.4 验证禁用用户

找一名已经绑定 CloudBase 认证账号的正常用户，点击「禁用」。

预期结果：

1. 弹出确认对话框，显示该用户的姓名。
2. 点击确认后，按钮显示“处理中...”。
3. 前端提示「用户已禁用」，列表刷新。
4. 该用户显示「已禁用」和「启用」按钮。

在 SQL 编辑器检查业务状态：

```sql
SELECT id, name, auth_user_id, status
FROM public.users
WHERE id = '填写用户ID';
```

预期：`status = disabled`。

到 CloudBase 控制台的身份认证用户管理里，检查对应认证账号是否已经被冻结。

再检查操作日志：

```sql
SELECT action, from_status, to_status,
       operator_auth_user_id, created_at
FROM public.user_status_logs
ORDER BY created_at DESC
LIMIT 5;
```

预期：有一条 `disable`，从 `active` 变为 `disabled`，操作者是当前管理员。

## 10.5 验证启用用户

选择刚才禁用的用户，点击「启用」，确认。

预期：

```text
CloudBase 认证状态：ACTIVE
业务用户状态：active
```

重新登录该账号，检查能否正常使用。操作日志里应该多一条 `enable`。

## 10.6 验证普通用户不能调用

使用 `is_admin = false` 的普通用户登录。

临时在项目里增加调试代码，直接调用：

```ts
await changeUserStatus("目标用户ID", "disable");
```

预期：

```text
当前账号没有管理员操作权限
```

并且目标用户的两个状态都没有变化。

这项测试非常重要。它验证的不是按钮是否隐藏，而是云函数真正执行了权限检查。测完删除调试代码。

## 10.7 验证未登录调用

退出登录，再用同样的方式调用云函数。

预期：请求被拒绝，或者云函数返回“当前请求没有有效的登录身份”，两个状态都没有变化。

这一项验证的是云函数的调用权限配置确实生效。如果未登录也能执行到后面的逻辑，需要回到第 6.3 节重新检查配置。

## 10.8 验证不能禁用自己

使用管理员账号，尝试禁用自己。

预期：

```text
不能禁用自己的账号
```

认证账号和业务状态都不发生变化。

## 10.9 验证最后一个管理员

准备一个只有一名有效管理员的测试环境。

**第一层：通过云函数。**

尝试禁用这名管理员（需要换一个账号，或者暂时去掉“不能禁用自己”的限制来测试）。

预期：提示「当前用户是最后一个正常管理员，不能禁用」。

**第二层：绕过云函数，直接在数据库里修改。**

在 SQL 编辑器里执行：

```sql
UPDATE public.users
SET status = 'disabled'
WHERE id = '最后一个管理员的UUID';
```

预期：数据库报错，错误信息里包含 `LAST_ACTIVE_ADMIN`，状态没有变化。

这一项验证触发器确实在数据库层守住了规则。即使用的是具备超级用户权限的 SQL 编辑器，触发器也会执行。

**第三层：并发（选做）。**

准备两名管理员，用两个浏览器，几乎同时点击“禁用对方”。

预期：最多只有一个操作成功，系统里至少保留一名有效管理员。

## 10.10 验证待开通用户

选择一名 `pending` 用户。

预期：

- 列表不显示启用、禁用按钮。
- 即使直接调用云函数，也提示“该用户尚未绑定 CloudBase 认证账号，无法执行此操作”。
- 业务状态保持 `pending`。

## 10.11 验证失败补偿

需要测试一个异常情况：认证账号已经修改，但业务表更新失败。

在测试环境，临时把云函数里业务状态更新的 SQL 改成一条会失败的语句，然后禁用一个用户，观察：

1. 云函数是否把认证账号恢复到了原来的状态。
2. 业务表是否没有更新。
3. 页面是否提示失败。

如果想验证“恢复也失败”的提示，可以再临时让回滚的调用失败，检查云函数日志里是否有“认证账号回滚失败”，页面是否提示管理员人工核对。

测试完成后，恢复正常代码并重新部署。

注意：这项测试应在测试环境中进行，不要直接在生产环境制造状态不一致。

## 10.12 观察已登录用户被禁用之后的表现

这一项的结论文档里没有预设，需要你实际观察并记录。

用两个浏览器：浏览器 A 登录一个普通用户并停留在后台页面，浏览器 B 用管理员账号禁用这个用户。

然后在浏览器 A 观察：

1. 刷新页面后会发生什么。业务账号同步函数此时会返回 `disabled`，页面应该提示「账号已停用」。
2. 不刷新页面，继续通过 SDK 访问数据，是否还能成功，持续多久。
3. 退出后重新登录，是否被拒绝。

认证账号被冻结，并不一定意味着已经签发的访问令牌立刻失效。所以真正的兜底，必须在数据库层：后续每张业务表的 RLS 策略，都要结合“当前用户状态为 active”来判断，而不能只看“是不是已登录”。这一点会在后续 RBAC 的章节里统一处理。

## 10.13 状态不一致时如何人工修复

如果出现“业务状态 active，但认证状态是 BLOCKED”这种不一致（比如回滚失败），用户列表里的 active 用户只会显示“禁用”按钮，没有入口可以修复。

可以在 CloudBase 控制台的身份认证用户管理里，直接把对应认证账号改回激活。也可以使用 CLI：

```bash
tcb user update <uid> --status ACTIVE
```

具体参数以 `tcb user update --help` 的输出为准。

另外也可以先点击“禁用”，让两个系统都回到一致的禁用状态，再点击“启用”。云函数对“已经是目标状态”的操作是幂等的，不会重复修改。

# 本篇总结

本篇完成了英语教学平台的用户状态管理。

与前面的用户新增、用户编辑不同，状态管理涉及两个独立系统：

- CloudBase 身份认证系统。
- PostgreSQL 业务用户表。

我们通过 Manager Node SDK 的 `modifyUser()` 实现认证账号冻结和激活，通过 `executePGSql()` 更新业务用户状态，并用云函数把这些管理员操作放在服务端执行，避免把管理权限暴露给浏览器。

本篇最重要的设计原则有四个：

**第一，业务状态和认证状态必须保持一致。**

业务状态决定用户在平台内部是否具备使用资格，认证状态决定用户是否能够通过身份认证。两者不能混为一谈。

**第二，管理员操作必须在服务端验证权限。**

前端隐藏按钮只是界面控制，真正的权限边界必须在云函数中执行。同时登录不等于管理员，调用权限的配置也要实测，不能假设一定生效。

**第三，不能被破坏的业务规则，放进数据库。**

“不能禁用最后一个管理员”这类规则，如果只放在云函数里，会有并发问题，也挡不住其他修改路径。用数据库触发器守住它，云函数里的检查只用来给出友好提示。

**第四，跨系统操作必须考虑失败补偿。**

认证账号和业务用户表不是一个事务，不能假设两个操作一定同时成功。发生失败时，需要尽可能恢复原状态，并留下可排查的信息。

本篇还沉淀了几个可以复用的做法：

- `ConfirmDialog`：以后删除数据、重置密码等需要二次确认的操作都可以复用。
- 通用的操作日志思路：`user_status_logs` 只由云函数写入，浏览器端没有任何权限，后面可以再加一个只读的查看页面。
- 云函数访问数据库时，让 SQL 自己判断条件，只返回计数或明确转换成文本的结果，不在 JavaScript 里解析数据库的布尔值。

到这里，用户管理已经具备：

- 用户列表。
- 用户新增。
- 用户编辑。
- 用户启用。
- 用户禁用。

下一篇开始设计 RBAC。目前系统里只有一个 `is_admin` 布尔标记来区分管理员，这是一个过渡方案。后面我们会建立角色表、权限表以及用户与角色的关联关系，并把“当前用户状态为 active”统一纳入各业务表的 RLS 策略中，彻底解决已登录用户被禁用之后的数据访问问题。
