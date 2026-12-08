CREATE OR REPLACE FUNCTION public.has_active_role()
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
    WHERE u.auth_user_id = public.current_auth_uid()
      AND u.status = 'active'
      AND r.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.has_active_role()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.has_active_role()
TO authenticated;