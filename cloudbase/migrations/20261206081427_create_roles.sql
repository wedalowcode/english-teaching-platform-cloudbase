-- 1. 角色状态枚举
CREATE TYPE public.role_status AS ENUM (
  'active',
  'disabled'
);

-- 2. 创建角色表
CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 稳定的角色编码
  code VARCHAR(50) NOT NULL
    CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),

  -- 角色名称
  name VARCHAR(100) NOT NULL,

  -- 角色描述
  description VARCHAR(255),

  -- 角色状态
  status public.role_status NOT NULL DEFAULT 'active',

  -- 是否是系统内置角色
  is_system BOOLEAN NOT NULL DEFAULT FALSE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. 角色编码唯一
CREATE UNIQUE INDEX roles_code_uq
ON public.roles (code);

-- 4. 角色名称忽略首尾空格和大小写后唯一
CREATE UNIQUE INDEX roles_name_normalized_uq
ON public.roles (LOWER(BTRIM(name)));

-- 5. 开启行级安全
ALTER TABLE public.roles
ENABLE ROW LEVEL SECURITY;

-- 6. 收回普通角色的默认访问权限
REVOKE ALL ON TABLE public.roles
FROM anon, authenticated;

-- 7. 允许登录用户查询角色
GRANT SELECT ON TABLE public.roles
TO authenticated;

-- 8. 允许新增角色
-- 只开放这三个字段：不能指定 id、状态、is_system 和时间
GRANT INSERT (code, name, description)
ON TABLE public.roles
TO authenticated;

-- 9. 允许修改名称、描述和状态
-- code 和 is_system 不在授权字段中，不能通过浏览器修改
GRANT UPDATE (name, description, status)
ON TABLE public.roles
TO authenticated;

-- 10. RLS 策略
-- 过渡方案：使用 is_active_admin() 判断管理员
-- 后续统一替换为：
--   SELECT -> has_permission('roles:list')
--   INSERT -> has_permission('roles:create')
--   UPDATE -> has_permission('roles:update')
CREATE POLICY roles_admin_select
ON public.roles
FOR SELECT
TO authenticated
USING (public.is_active_admin());

CREATE POLICY roles_admin_insert
ON public.roles
FOR INSERT
TO authenticated
WITH CHECK (public.is_active_admin());

CREATE POLICY roles_admin_update
ON public.roles
FOR UPDATE
TO authenticated
USING (public.is_active_admin())
WITH CHECK (public.is_active_admin());

-- 11. 自动维护更新时间
CREATE TRIGGER trg_roles_set_updated_at
BEFORE UPDATE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();