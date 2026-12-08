INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order,
  status
)
VALUES (
  'roles:assign_permissions',
  '分配角色权限',
  '为角色添加或移除功能权限',
  'roles',
  50,
  'active'
);

CREATE POLICY permissions_role_assignment_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.is_active_user())
  AND (
    SELECT public.has_permission('roles:assign_permissions')
  )
);

DROP POLICY IF EXISTS role_permissions_admin_select
ON public.role_permissions;

CREATE POLICY role_permissions_admin_select
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.is_active_admin())
  AND (
    SELECT public.has_permission('roles:assign_permissions')
  )
);

DROP POLICY IF EXISTS role_permissions_admin_insert
ON public.role_permissions;

CREATE POLICY role_permissions_admin_insert
ON public.role_permissions
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.is_active_admin())
  AND (
    SELECT public.has_permission('roles:assign_permissions')
  )
);

DROP POLICY IF EXISTS role_permissions_admin_delete
ON public.role_permissions;

CREATE POLICY role_permissions_admin_delete
ON public.role_permissions
FOR DELETE
TO authenticated
USING (
  (SELECT public.is_active_admin())
  AND (
    SELECT public.has_permission('roles:assign_permissions')
  )
);