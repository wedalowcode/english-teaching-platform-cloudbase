-- 基线 04：RLS 策略（终态）
-- 依赖：20260101000002_functions.sql
-- 说明：只按权限码判断，不再使用 is_admin；新库直接 CREATE 最终策略

-- 业务用户
CREATE POLICY users_permission_select
ON public.users
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('users:list'))
);

CREATE POLICY users_permission_insert
ON public.users
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('users:create'))
);

CREATE POLICY users_permission_update
ON public.users
FOR UPDATE
TO authenticated
USING (
  (SELECT public.has_permission('users:update'))
)
WITH CHECK (
  (SELECT public.has_permission('users:update'))
);

-- 角色
-- 拥有 roles:list 或 users:assign_role 的用户都可以读取角色目录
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

CREATE POLICY roles_permission_insert
ON public.roles
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('roles:create'))
);

CREATE POLICY roles_permission_update
ON public.roles
FOR UPDATE
TO authenticated
USING (
  (
    SELECT
      public.has_permission('roles:update')
      OR public.has_permission('roles:set_status')
  )
)
WITH CHECK (
  (
    SELECT
      public.has_permission('roles:update')
      OR public.has_permission('roles:set_status')
  )
);

-- 用户角色关联
CREATE POLICY user_roles_permission_select
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission('users:assign_role')
  )
);

CREATE POLICY user_roles_permission_insert
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
  AND (
    NOT public.is_super_admin_role(role_id)
    OR public.is_super_admin()
  )
);

CREATE POLICY user_roles_permission_delete
ON public.user_roles
FOR DELETE
TO authenticated
USING (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
  AND (
    NOT public.is_super_admin_role(role_id)
    OR public.is_super_admin()
  )
);

-- 权限目录
-- 能查看权限目录或能分配角色权限的用户都可以读取
CREATE POLICY permissions_authorized_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission('permissions:list')
  )
  OR
  (
    SELECT public.has_permission('roles:assign_permissions')
  )
);

-- 角色权限关联
-- 客户端只读，写入统一通过 save_role_permissions
CREATE POLICY role_permissions_permission_select
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('roles:assign_permissions'))
);

-- 角色数据范围
CREATE POLICY role_data_scopes_select
ON public.role_data_scopes
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'roles:assign_data_scopes'
    )
  )
);
