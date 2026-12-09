-- 基线 02：表、索引、RLS 开关与表级授权（终态）
-- 依赖：20260101000000_reset.sql
-- 说明：
--   1. 不再创建 users.is_admin，授权统一由 user_roles + role_permissions 决定
--   2. 表级授权按终态写全，不依赖任何历史迁移
--   3. 依赖函数的列默认值在 03_functions.sql 中补充

-- 枚举
CREATE TYPE public.business_user_status AS ENUM (
  'pending',
  'active',
  'disabled'
);

CREATE TYPE public.role_status AS ENUM (
  'active',
  'disabled'
);

CREATE TYPE public.permission_status AS ENUM (
  'active',
  'disabled'
);

-- 业务用户
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  auth_user_id VARCHAR(64),

  name VARCHAR(100) NOT NULL,

  email VARCHAR(255) NOT NULL,

  phone VARCHAR(30),

  status public.business_user_status
    NOT NULL DEFAULT 'pending',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX users_email_normalized_uq
ON public.users (LOWER(BTRIM(email)));

CREATE UNIQUE INDEX users_auth_user_id_uq
ON public.users (auth_user_id)
WHERE auth_user_id IS NOT NULL;

ALTER TABLE public.users
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users
FROM anon, authenticated;

GRANT SELECT ON TABLE public.users
TO authenticated;

GRANT INSERT (name, email, phone)
ON TABLE public.users
TO authenticated;

GRANT UPDATE (name, phone)
ON TABLE public.users
TO authenticated;

-- 角色
CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  code VARCHAR(50) NOT NULL
    CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),

  name VARCHAR(100) NOT NULL,

  description VARCHAR(255),

  status public.role_status NOT NULL DEFAULT 'active',

  is_system BOOLEAN NOT NULL DEFAULT FALSE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX roles_code_uq
ON public.roles (code);

CREATE UNIQUE INDEX roles_name_normalized_uq
ON public.roles (LOWER(BTRIM(name)));

ALTER TABLE public.roles
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.roles
FROM anon, authenticated;

GRANT SELECT ON TABLE public.roles
TO authenticated;

GRANT INSERT (code, name, description)
ON TABLE public.roles
TO authenticated;

GRANT UPDATE (name, description, status)
ON TABLE public.roles
TO authenticated;

-- 用户与角色的关联
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE CASCADE,

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  -- 添加成员的认证账号 UID，默认值在 03_functions.sql 中补充
  assigned_by VARCHAR(64),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT user_roles_user_role_uq
    UNIQUE (user_id, role_id)
);

CREATE INDEX user_roles_role_idx
ON public.user_roles (role_id);

ALTER TABLE public.user_roles
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_roles
FROM anon, authenticated;

GRANT SELECT ON TABLE public.user_roles
TO authenticated;

GRANT INSERT (user_id, role_id)
ON TABLE public.user_roles
TO authenticated;

GRANT DELETE ON TABLE public.user_roles
TO authenticated;

-- 权限目录
CREATE TABLE public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  code VARCHAR(100) NOT NULL
    CHECK (
      code ~ '^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$'
    ),

  name VARCHAR(100) NOT NULL,

  description VARCHAR(255),

  module VARCHAR(50) NOT NULL,

  sort_order INTEGER NOT NULL DEFAULT 0,

  status public.permission_status NOT NULL DEFAULT 'active',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT permissions_module_matches_code
    CHECK (
      module = split_part(code, ':', 1)
    )
);

CREATE UNIQUE INDEX permissions_code_uq
ON public.permissions (code);

CREATE INDEX permissions_module_sort_idx
ON public.permissions (module, sort_order);

ALTER TABLE public.permissions
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.permissions
FROM anon, authenticated;

GRANT SELECT ON TABLE public.permissions
TO authenticated;

-- 角色与权限的关联（写入只走受控 RPC）
CREATE TABLE public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  permission_id UUID NOT NULL
    REFERENCES public.permissions(id)
    ON DELETE RESTRICT,

  -- 授权操作者，默认值在 03_functions.sql 中补充
  granted_by VARCHAR(64),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT role_permissions_role_permission_uq
    UNIQUE (role_id, permission_id)
);

CREATE INDEX role_permissions_permission_idx
ON public.role_permissions (permission_id);

ALTER TABLE public.role_permissions
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.role_permissions
FROM anon, authenticated;

-- 客户端只读；新增与删除统一通过 save_role_permissions 完成
GRANT SELECT ON TABLE public.role_permissions
TO authenticated;

-- 角色数据范围（只读表 + 受控 RPC 写入）
CREATE TABLE public.role_data_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  module VARCHAR(50) NOT NULL,

  view_scope VARCHAR(10) NOT NULL DEFAULT 'none'
    CHECK (
      view_scope IN ('none', 'own', 'all')
    ),

  edit_scope VARCHAR(10) NOT NULL DEFAULT 'none'
    CHECK (
      edit_scope IN ('none', 'own', 'all')
    ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT role_data_scopes_role_module_uq
    UNIQUE (role_id, module),

  CONSTRAINT role_data_scopes_edit_within_view
    CHECK (
      (view_scope = 'none' AND edit_scope = 'none')
      OR (view_scope = 'own' AND edit_scope IN ('none', 'own'))
      OR (view_scope = 'all')
    )
);

CREATE INDEX role_data_scopes_module_idx
ON public.role_data_scopes (module);

ALTER TABLE public.role_data_scopes
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.role_data_scopes
FROM anon, authenticated;

GRANT SELECT ON TABLE public.role_data_scopes
TO authenticated;

-- 用户操作日志（只由云函数写入）
CREATE TABLE public.user_operation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id UUID NOT NULL,

  operator_auth_user_id VARCHAR(64) NOT NULL,

  action VARCHAR(20) NOT NULL,

  from_status public.business_user_status,

  to_status public.business_user_status,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT user_operation_logs_action_check
    CHECK (action IN ('enable', 'disable', 'reset_password'))
);

CREATE INDEX user_operation_logs_user_id_idx
ON public.user_operation_logs (user_id, created_at DESC);

ALTER TABLE public.user_operation_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_operation_logs
FROM anon, authenticated;

-- 审计日志（由触发器写入）
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  actor_auth_user_id VARCHAR(64),

  target_type VARCHAR(50) NOT NULL,

  target_id TEXT NOT NULL,

  action VARCHAR(20) NOT NULL,

  before_data JSONB,

  after_data JSONB,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_logs_target_idx
ON public.audit_logs (target_type, target_id, created_at DESC);

CREATE INDEX audit_logs_actor_idx
ON public.audit_logs (actor_auth_user_id, created_at DESC);

ALTER TABLE public.audit_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.audit_logs
FROM anon, authenticated;
