-- 1. 只允许 authenticated 角色写入指定字段
-- 不允许前端直接写入 auth_user_id、is_admin、status 等字段
GRANT INSERT (name, email, phone)
ON TABLE public.users
TO authenticated;

-- 2. 只有有效管理员可以新增业务用户
CREATE POLICY users_admin_insert
ON public.users
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin()
);