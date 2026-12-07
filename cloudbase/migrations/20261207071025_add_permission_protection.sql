CREATE OR REPLACE FUNCTION public.protect_super_admin_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.roles r
    JOIN public.permissions p
      ON p.id = OLD.permission_id
    WHERE r.id = OLD.role_id
      AND r.code = 'super_admin'
      AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'SUPER_ADMIN_PERMISSION_PROTECTED';
  END IF;

  RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION
public.protect_super_admin_permissions()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_role_permissions_protect_super_admin
BEFORE DELETE
ON public.role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.protect_super_admin_permissions();

CREATE OR REPLACE FUNCTION public.grant_permission_to_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.role_permissions (
    role_id,
    permission_id,
    granted_by
  )
  SELECT
    r.id,
    NEW.id,
    NULL
  FROM public.roles r
  WHERE r.code = 'super_admin'
  ON CONFLICT (role_id, permission_id)
  DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION
public.grant_permission_to_super_admin()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_permissions_grant_super_admin
AFTER INSERT
ON public.permissions
FOR EACH ROW
EXECUTE FUNCTION public.grant_permission_to_super_admin();