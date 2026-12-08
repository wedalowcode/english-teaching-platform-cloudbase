-- 将指定账号加入超级管理员角色
-- 背景：RBAC 切换后菜单由 user_roles 决定，旧 is_admin 不再生效
INSERT INTO public.user_roles (user_id, role_id)
SELECT
  u.id,
  r.id
FROM public.users u
CROSS JOIN public.roles r
WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM('lowcode8856@gmail.com'))
  AND r.code = 'super_admin'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 校验：账号或角色不存在时让迁移直接失败
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.users u ON u.id = ur.user_id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM('lowcode8856@gmail.com'))
      AND r.code = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'SUPER_ADMIN_ASSIGN_FAILED';
  END IF;
END;
$$;
