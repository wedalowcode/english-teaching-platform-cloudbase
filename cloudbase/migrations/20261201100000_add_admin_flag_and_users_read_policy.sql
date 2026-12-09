-- 1. 增加管理员标记
ALTER TABLE public.users
ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. 判断当前登录用户是否是有效管理员
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.auth_user_id = auth.uid()::text
      AND u.status = 'active'
      AND u.is_admin IS TRUE
  )
$$;

REVOKE EXECUTE ON FUNCTION
public.is_active_admin()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.is_active_admin()
TO authenticated;

-- 3. 允许登录用户读取 users 表，但具体能读到哪些行由 RLS 策略决定
GRANT SELECT ON TABLE public.users
TO authenticated;

-- 4. 只有有效管理员才能读取用户列表
CREATE POLICY users_admin_select
ON public.users
FOR SELECT
TO authenticated
USING (public.is_active_admin());