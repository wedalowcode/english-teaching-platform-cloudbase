# 数据库迁移说明

本目录只保留一套可重复初始化的基线（baseline），新的 CloudBase 环境按顺序执行 5 个文件即可达到当前数据库终态。

## 目录结构

```text
cloudbase/migrations/
  20260101000000_reset.sql      # 清空本应用对象（仅开发库使用）
  20260101000001_schema.sql     # 枚举、表、索引、RLS 开关、表级授权
  20260101000002_functions.sql  # 函数、触发器、RPC
  20260101000003_policies.sql   # RLS 策略（仅按权限码）
  20260101000004_seeds.sql      # 系统角色、权限目录、超管角色授权
  20261209140000_fix_data_scope_rules.sql  # 已有环境的增量修正（新环境可忽略）
  README.md
```

设计原则：

- 只保留终态，不再保留历史上多次 `CREATE OR REPLACE` 的中间版本。
- `public.users` 不再创建 `is_admin` 列，授权统一使用 `user_roles` + `role_permissions`。
- 策略使用稳定名称，新库直接 `CREATE POLICY`，无需先 `DROP`。
- `GRANT` / `REVOKE` 按终态写全，不依赖任何历史迁移。
- 不在基线里绑定具体账号为超级管理员。

## 新环境初始化

1. 创建 CloudBase 环境与 PostgreSQL。
2. 按文件名顺序执行 `reset` → `schema` → `functions` → `policies` → `seeds`。
3. 通过 CloudBase Auth 注册管理员账号。
4. 写入业务用户并绑定超级管理员角色（见下一节）。
5. 启动前端并登录验证：用户列表、角色权限、数据范围页面应可正常访问。

> `reset` 会删除本应用的业务表和业务数据，但不会触碰 `auth` schema。仅用于空库或可重建的开发库，**不要在有数据的生产库执行**。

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

## 已有环境

- 已经执行过历史迁移的环境，**不要重放这套基线**，否则会与现有对象冲突。
- 历史迁移文件已移入 `cloudbase/migrations/_archive/`，仅用于查阅，不参与新环境初始化。
- 需要修正数据范围规则时，执行 `20261209140000_fix_data_scope_rules.sql`：
  - 超级管理员默认拥有全部数据范围，不再依赖 `role_data_scopes` 配置；
  - 收紧 `view_scope` / `edit_scope` 组合约束。
- 其他差异仍需单独编写升级迁移，或重建数据库。

## 后续增量

基线发布后，新需求只追加新迁移，例如：

```text
20261209140000_fix_data_scope_rules.sql
20261215000001_add_customers_table.sql
20261220000001_add_customers_list_permission.sql
```

规则：

- 文件名格式为 `<14 位版本号>_<小写字母和下划线>.sql`。
- 只描述相对当前基线的变化，不再回头修改这 5 个基线文件（未发布前除外）。
- 新增权限码时，同时更新 `src/modules/permissions/constants.ts`，`pnpm check:permissions` 会校验源码与种子是否一致。
