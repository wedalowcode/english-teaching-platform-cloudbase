DROP POLICY IF EXISTS users_admin_select
ON public.users;

DROP POLICY IF EXISTS users_admin_insert
ON public.users;

DROP POLICY IF EXISTS users_admin_update
ON public.users;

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

GRANT SELECT ON TABLE public.users
TO authenticated;

GRANT INSERT (name, email, phone)
ON TABLE public.users
TO authenticated;

GRANT UPDATE (name, phone)
ON TABLE public.users
TO authenticated;

DROP POLICY IF EXISTS roles_admin_select
ON public.roles;

DROP POLICY IF EXISTS roles_admin_insert
ON public.roles;

DROP POLICY IF EXISTS roles_admin_update
ON public.roles;

CREATE POLICY roles_permission_select
ON public.roles
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('roles:list'))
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

CREATE OR REPLACE FUNCTION public.check_role_update_permission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT public.has_permission('roles:set_status') THEN
      RAISE EXCEPTION 'ROLE_SET_STATUS_FORBIDDEN';
    END IF;
  ELSE
    IF NOT public.has_permission('roles:update') THEN
      RAISE EXCEPTION 'ROLE_UPDATE_FORBIDDEN';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_roles_check_update_permission
BEFORE UPDATE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.check_role_update_permission();

REVOKE EXECUTE ON FUNCTION
public.check_role_update_permission()
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.roles
TO authenticated;

GRANT INSERT (code, name, description)
ON TABLE public.roles
TO authenticated;

GRANT UPDATE (name, description, status)
ON TABLE public.roles
TO authenticated;

DROP POLICY IF EXISTS user_roles_admin_select
ON public.user_roles;

DROP POLICY IF EXISTS user_roles_admin_insert
ON public.user_roles;

DROP POLICY IF EXISTS user_roles_admin_delete
ON public.user_roles;

CREATE POLICY user_roles_permission_select
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('users:assign_role'))
);

CREATE POLICY user_roles_permission_insert
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
);

CREATE POLICY user_roles_permission_delete
ON public.user_roles
FOR DELETE
TO authenticated
USING (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
);

GRANT SELECT ON TABLE public.user_roles
TO authenticated;

GRANT INSERT (user_id, role_id)
ON TABLE public.user_roles
TO authenticated;

GRANT DELETE ON TABLE public.user_roles
TO authenticated;

DROP POLICY IF EXISTS role_permissions_admin_select
ON public.role_permissions;

DROP POLICY IF EXISTS role_permissions_admin_insert
ON public.role_permissions;

DROP POLICY IF EXISTS role_permissions_admin_delete
ON public.role_permissions;

CREATE POLICY role_permissions_permission_select
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('roles:assign_permissions'))
);

CREATE POLICY role_permissions_permission_insert
ON public.role_permissions
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('roles:assign_permissions'))
);

CREATE POLICY role_permissions_permission_delete
ON public.role_permissions
FOR DELETE
TO authenticated
USING (
  (SELECT public.has_permission('roles:assign_permissions'))
);

GRANT SELECT ON TABLE public.role_permissions
TO authenticated;

GRANT INSERT (role_id, permission_id)
ON TABLE public.role_permissions
TO authenticated;

GRANT DELETE ON TABLE public.role_permissions
TO authenticated;