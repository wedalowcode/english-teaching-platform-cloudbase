-- 1. 创建用户角色关联表
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE CASCADE,

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  -- 添加成员的认证账号 UID
  -- 迁移导入的历史数据可能没有操作者，因此允许为空
  assigned_by VARCHAR(64) DEFAULT auth.uid()::text,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- 一个用户不能重复加入同一个角色
  CONSTRAINT user_roles_user_role_uq
    UNIQUE (user_id, role_id)
);

-- 2. 按角色查询成员时使用
CREATE INDEX user_roles_role_idx
ON public.user_roles (role_id);

-- 3. 开启 RLS
ALTER TABLE public.user_roles
ENABLE ROW LEVEL SECURITY;

-- 4. 收回默认权限
REVOKE ALL ON TABLE public.user_roles
FROM anon, authenticated;

-- 5. 允许登录用户查询关联记录
GRANT SELECT ON TABLE public.user_roles
TO authenticated;

-- 6. 只允许插入 user_id、role_id
-- assigned_by 由数据库默认值自动取得
GRANT INSERT (user_id, role_id)
ON public.user_roles
TO authenticated;

-- 7. 允许删除关联记录
GRANT DELETE ON TABLE public.user_roles
TO authenticated;

CREATE OR REPLACE FUNCTION public.current_business_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()::text
  LIMIT 1
$$;

REVOKE EXECUTE ON FUNCTION public.current_business_user_id()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_business_user_id()
TO authenticated;

-- 管理员可以读取角色成员关系
CREATE POLICY user_roles_admin_select
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  public.is_active_admin()
);

-- 管理员可以添加成员，但不能给自己添加角色
CREATE POLICY user_roles_admin_insert
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin()
  AND user_id IS DISTINCT FROM public.current_business_user_id()
);

-- 管理员可以移除成员，但不能移除自己的角色关系
CREATE POLICY user_roles_admin_delete
ON public.user_roles
FOR DELETE
TO authenticated
USING (
  public.is_active_admin()
  AND user_id IS DISTINCT FROM public.current_business_user_id()
);

CREATE OR REPLACE FUNCTION public.protect_last_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- 只处理超级管理员角色
  IF OLD.role_id = (
    SELECT id
    FROM public.roles
    WHERE code = 'super_admin'
  ) THEN

    -- 锁定超级管理员关联的用户和关联记录
    -- 统一排序，减少并发操作发生死锁的机会
    PERFORM u.id, ur.id
    FROM public.user_roles ur
    JOIN public.users u ON u.id = ur.user_id
    WHERE ur.role_id = OLD.role_id
    ORDER BY u.id, ur.id
    FOR UPDATE OF u, ur;

    -- 如果当前删除的用户是有效超级管理员，
    -- 并且没有其他有效超级管理员，则拒绝删除
    IF EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = OLD.user_id
        AND status = 'active'
        AND auth_user_id IS NOT NULL
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.users u ON u.id = ur.user_id
      WHERE ur.role_id = OLD.role_id
        AND ur.user_id <> OLD.user_id
        AND u.status = 'active'
        AND u.auth_user_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'LAST_SUPER_ADMIN';
    END IF;

  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_user_roles_protect_last_super_admin
BEFORE DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_super_admin();

REVOKE EXECUTE ON FUNCTION public.protect_last_super_admin()
FROM PUBLIC, anon, authenticated;

INSERT INTO public.user_roles (user_id, role_id)
SELECT
  u.id,
  r.id
FROM public.users u
CROSS JOIN public.roles r
WHERE u.is_admin IS TRUE
  AND r.code = 'super_admin'
ON CONFLICT (user_id, role_id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.users u ON u.id = ur.user_id
    WHERE r.code = 'super_admin'
      AND u.status = 'active'
      AND u.auth_user_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'NO_ACTIVE_SUPER_ADMIN';
  END IF;
END;
$$;

CREATE TRIGGER trg_user_roles_audit
AFTER INSERT OR DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();