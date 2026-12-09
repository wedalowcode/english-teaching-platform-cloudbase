-- 1. 只允许 authenticated 角色修改姓名和手机号
GRANT UPDATE (name, phone)
ON TABLE public.users
TO authenticated;

-- 2. 只有有效管理员可以更新用户资料
CREATE POLICY users_admin_update
ON public.users
FOR UPDATE
TO authenticated
USING (
  public.is_active_admin()
)
WITH CHECK (
  public.is_active_admin()
);

-- 3. 通用的 updated_at 维护函数
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();

  RETURN NEW;
END;
$$;

-- 4. 更新用户时，自动维护 updated_at
CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();