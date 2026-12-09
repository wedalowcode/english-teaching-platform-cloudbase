-- 第19篇：在用户管理中分配角色
-- 1. 新增用户角色保存 RPC
-- 使用 SECURITY INVOKER，继续沿用 user_roles 的表权限与 RLS 策略
-- 超级管理员成员保护由第18篇的触发器负责，这里不重复实现
CREATE OR REPLACE FUNCTION public.save_user_roles(
  p_user_id UUID,
  p_role_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role_ids UUID[];
BEGIN

  -- 1. 检查操作权限
  IF NOT public.has_permission('users:assign_role') THEN
    RAISE EXCEPTION 'USER_ROLE_FORBIDDEN';
  END IF;

  -- 2. 禁止修改自己的角色
  IF p_user_id IS NOT DISTINCT FROM
     public.current_business_user_id() THEN

    RAISE EXCEPTION 'USER_ROLE_SELF_ASSIGN_FORBIDDEN';

  END IF;

  -- 3. 目标用户必须存在
  IF NOT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = p_user_id
  ) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 4. 去重并处理空数组
  SELECT COALESCE(
    ARRAY_AGG(DISTINCT item),
    ARRAY[]::UUID[]
  )
  INTO v_role_ids
  FROM UNNEST(
    COALESCE(p_role_ids, ARRAY[]::UUID[])
  ) AS item;

  -- 5. 检查提交的角色是否存在
  IF EXISTS (
    SELECT 1
    FROM UNNEST(v_role_ids) AS selected(role_id)
    LEFT JOIN public.roles r
      ON r.id = selected.role_id
    WHERE r.id IS NULL
  ) THEN

    RAISE EXCEPTION 'ROLE_NOT_FOUND';

  END IF;

  -- 6. 不能新增已经停用的角色
  -- 已经拥有的停用角色可以保留，也可以取消
  IF EXISTS (
    SELECT 1
    FROM UNNEST(v_role_ids) AS selected(role_id)
    JOIN public.roles r
      ON r.id = selected.role_id
    WHERE r.status = 'disabled'
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = p_user_id
          AND ur.role_id = r.id
      )
  ) THEN

    RAISE EXCEPTION 'ROLE_NOT_FOUND';

  END IF;

  -- 7. 删除不再选择的角色
  DELETE FROM public.user_roles
  WHERE user_id = p_user_id
    AND NOT (role_id = ANY(v_role_ids));

  -- 8. 插入新增的角色
  INSERT INTO public.user_roles (
    user_id,
    role_id
  )
  SELECT
    p_user_id,
    selected.role_id
  FROM UNNEST(v_role_ids) AS selected(role_id)
  ON CONFLICT (user_id, role_id)
  DO NOTHING;

END;
$$;

REVOKE ALL ON FUNCTION
  public.save_user_roles(UUID, UUID[])
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.save_user_roles(UUID, UUID[])
TO authenticated;

-- 2. 角色表的读取策略与权限体系对齐
-- 拥有 roles:list 或 users:assign_role 的用户都可以读取角色目录
DROP POLICY IF EXISTS
  roles_admin_select
ON public.roles;

DROP POLICY IF EXISTS
  roles_permission_select
ON public.roles;

DROP POLICY IF EXISTS
  roles_authorized_select
ON public.roles;

CREATE POLICY roles_authorized_select
ON public.roles
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission('roles:list')
  )
  OR
  (
    SELECT public.has_permission('users:assign_role')
  )
);

GRANT SELECT ON TABLE public.roles
TO authenticated;

-- 3. 用户角色关联表的读取策略
-- 保证分配角色抽屉可以读取目标用户已有的角色关联
DROP POLICY IF EXISTS
  user_roles_admin_select
ON public.user_roles;

DROP POLICY IF EXISTS
  user_roles_permission_select
ON public.user_roles;

CREATE POLICY user_roles_permission_select
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission('users:assign_role')
  )
);

GRANT SELECT ON TABLE public.user_roles
TO authenticated;
