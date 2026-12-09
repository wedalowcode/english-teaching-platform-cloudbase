# 数据库迁移说明

本目录同时服务两类环境，**根目录与 `_baseline/` 的用途不同**：

- **已有环境**：沿用根目录下的历史迁移与增量迁移，通过 `tcb db pg migration up` 执行。
- **新环境**：直接按顺序执行 `_baseline/` 下的 5 个文件，一次得到干净终态。

## 目录结构

```text
cloudbase/migrations/
  # —— 已有环境：与远端 migration history 对齐 ——
  20261130100000_create_public_users.sql
  ...
  20261209130000_role_data_scopes.sql
  20261209140000_fix_data_scope_rules.sql
  20261209171219_create_customers.sql

  # —— 新环境：干净基线，不参与 migration up ——
  _baseline/
    20260101000000_reset.sql
    20260101000001_schema.sql
    20260101000002_functions.sql
    20260101000003_policies.sql
    20260101000004_seeds.sql

  README.md
```

> CloudBase CLI 只扫描根目录下形如 `<14 位版本号>_<名称>.sql` 的文件，不会递归子目录。因此基线放在 `_baseline/`，既保留给新环境使用，又不会参与已有环境的 `migration up`。

设计原则：

- 根目录只放会写入 migration history 的文件；基线只放 `_baseline/`。
- 基线只保留终态，不再保留历史上多次 `CREATE OR REPLACE` 的中间版本。
- `public.users` 在基线中不创建 `is_admin` 列，授权统一使用 `user_roles` + `role_permissions`。
- 策略使用稳定名称，新库直接 `CREATE POLICY`，无需先 `DROP`。
- `GRANT` / `REVOKE` 按终态写全，不依赖任何历史迁移。
- 不在基线里绑定具体账号为超级管理员。

## 新环境初始化

### 方式一：干净基线（推荐用于阅读和快速起步）

1. 创建 CloudBase 环境与 PostgreSQL。
2. 按文件名顺序执行 `_baseline/` 下的 5 个文件：
   `reset` → `schema` → `functions` → `policies` → `seeds`。
3. 通过 CloudBase Auth 注册管理员账号。
4. 写入业务用户并绑定超级管理员角色（见下一节）。
5. 启动前端并登录验证：用户列表、角色权限、数据范围页面应可正常访问。

> `reset` 会删除本应用的业务表和业务数据，但不会触碰 `auth` schema。仅用于空库或可重建的开发库，**不要在有数据的生产库执行**。

> 方式一不会写入远端 migration history。之后若要继续使用 CLI 增量迁移，请改用方式二，或手工执行增量 SQL。

### 方式二：重放根目录历史（需要继续用 CLI 管理迁移时）

如果希望之后继续使用 `tcb db pg migration up`，直接对空环境执行：

```bash
tcb db pg migration up -e <环境ID> --dry-run
tcb db pg migration up -e <环境ID>
```

这样远端 history 与根目录文件保持一致。代价是会保留 `is_admin` 等历史对象。

## 已有环境

- 根目录文件必须与远端 migration history 保持一致；不要删除、改名或把历史文件移出根目录。
- 直接把 `_baseline/` 里的文件放回根目录会报 `local_migration_before_latest_remote`，因为基线版本早于远端最新版本。
- 如果本地文件与远端漂移，使用：
  - `tcb db pg migration fetch -e <环境ID>` 全量拉取远端 history；
  - 或 `tcb db pg migration repair <version> -e <环境ID>` 修正单条记录。
- `20261209140000_fix_data_scope_rules.sql` 已包含：
  - 超级管理员默认拥有全部数据范围，不再依赖 `role_data_scopes` 配置；
  - 更严格的 `view_scope` / `edit_scope` 组合约束。

## 首个超级管理员

基线只保证「存在 super_admin 角色和完整权限目录」，不写入任何真实邮箱或用户 ID。

首次绑定需要在数据库控制台（表所有者权限）手动执行。因为 `user_roles` 上有超级管理员成员保护触发器 `trg_user_roles_super_admin_guard`，在还没有任何超级管理员时它会拒绝插入，所以引导阶段需要临时关闭该触发器：

```sql
-- 1. 业务用户已存在时，按邮箱绑定 super_admin
ALTER TABLE public.user_roles
DISABLE TRIGGER trg_user_roles_super_admin_guard;

INSERT INTO public.user_roles (user_id, role_id)
SELECT u.id, r.id
FROM public.users u
CROSS JOIN public.roles r
WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM('admin@example.com'))
  AND r.code = 'super_admin'
ON CONFLICT (user_id, role_id) DO NOTHING;

ALTER TABLE public.user_roles
ENABLE TRIGGER trg_user_roles_super_admin_guard;

-- 2. 校验
SELECT u.email, r.code
FROM public.user_roles ur
JOIN public.users u ON u.id = ur.user_id
JOIN public.roles r ON r.id = ur.role_id
WHERE r.code = 'super_admin';
```

> `DISABLE TRIGGER` 需要表所有者权限。若控制台账号没有该权限，可在具备权限的会话中执行，或改用 `SET session_replication_role = replica;` 临时关闭触发器后记得恢复为 `origin`。

如果业务用户还不存在：先在 `public.users` 插入一条 `status = 'active'` 的记录并填写认证账号邮箱，登录时会通过 `rpc_get_app_session` 自动绑定 `auth_user_id`；或先登录一次让会话 RPC 自动匹配，再执行上面的授权 SQL。

## 后续增量

新需求只追加根目录迁移，例如：

```text
20261209171219_create_customers.sql
20261215000001_add_customers_list_permission.sql
```

规则：

- 文件名格式为 `<14 位版本号>_<小写字母和下划线>.sql`，版本号必须大于远端最新版本。
- 只描述相对当前基线的变化，不回头修改 `_baseline/` 中的 5 个文件。
- 新增权限码时，同时更新 `src/modules/permissions/constants.ts`，`pnpm check:permissions` 会校验源码与种子是否一致。
