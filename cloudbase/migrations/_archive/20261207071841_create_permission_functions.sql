CREATE OR REPLACE FUNCTION public._user_has_permission_internal(
  p_auth_uid TEXT,
  p_permission_code TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.user_roles ur
      ON ur.user_id = u.id
    JOIN public.roles r
      ON r.id = ur.role_id
    JOIN public.role_permissions rp
      ON rp.role_id = r.id
    JOIN public.permissions p
      ON p.id = rp.permission_id
    WHERE u.auth_user_id = p_auth_uid
      AND u.status = 'active'
      AND r.status = 'active'
      AND p.status = 'active'
      AND p.code::text = p_permission_code
  );
$$;

REVOKE ALL ON FUNCTION
public._user_has_permission_internal(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.has_permission(
  p_permission_code TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT public._user_has_permission_internal(
    public.current_auth_uid(),
    p_permission_code
  );
$$;

REVOKE ALL ON FUNCTION
public.has_permission(TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.has_permission(TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.user_has_permission(
  p_auth_uid TEXT,
  p_permission_code TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT public._user_has_permission_internal(
    p_auth_uid,
    p_permission_code
  );
$$;

REVOKE ALL ON FUNCTION
public.user_has_permission(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_permission_codes()
RETURNS TABLE (
  permission_code TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT DISTINCT
    p.code::text
  FROM public.users u
  JOIN public.user_roles ur
    ON ur.user_id = u.id
  JOIN public.roles r
    ON r.id = ur.role_id
  JOIN public.role_permissions rp
    ON rp.role_id = r.id
  JOIN public.permissions p
    ON p.id = rp.permission_id
  WHERE u.auth_user_id = public.current_auth_uid()
    AND u.status = 'active'
    AND r.status = 'active'
    AND p.status = 'active';
$$;

REVOKE ALL ON FUNCTION
public.get_my_permission_codes()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.get_my_permission_codes()
TO authenticated;

DROP POLICY permissions_authenticated_select
ON public.permissions;

CREATE POLICY permissions_authenticated_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
  AND public.has_permission('permissions:list')
);