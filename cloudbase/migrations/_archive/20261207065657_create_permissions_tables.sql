CREATE OR REPLACE FUNCTION public.current_auth_uid()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  RETURN auth.uid()::text;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.auth_user_id = public.current_auth_uid()
      AND u.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_user()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_active_user()
TO authenticated;

CREATE TYPE public.permission_status AS ENUM (
  'active',
  'disabled'
);

CREATE TABLE public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  code VARCHAR(100) NOT NULL
    CHECK (
      code ~ '^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$'
    ),

  name VARCHAR(100) NOT NULL,

  description VARCHAR(255),

  module VARCHAR(50) NOT NULL,

  sort_order INTEGER NOT NULL DEFAULT 0,

  status public.permission_status NOT NULL DEFAULT 'active',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT permissions_module_matches_code
    CHECK (
      module = split_part(code, ':', 1)
    )
);

CREATE UNIQUE INDEX permissions_code_uq
ON public.permissions (code);

CREATE INDEX permissions_module_sort_idx
ON public.permissions (module, sort_order);

CREATE TABLE public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  permission_id UUID NOT NULL
    REFERENCES public.permissions(id)
    ON DELETE RESTRICT,

  granted_by VARCHAR(64)
    DEFAULT public.current_auth_uid(),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT role_permissions_role_permission_uq
    UNIQUE (role_id, permission_id)
);

CREATE INDEX role_permissions_permission_idx
ON public.role_permissions (permission_id);

ALTER TABLE public.user_roles
ALTER COLUMN assigned_by
SET DEFAULT public.current_auth_uid();

ALTER TABLE public.permissions
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.permissions
FROM anon, authenticated;

GRANT SELECT ON TABLE public.permissions
TO authenticated;

CREATE POLICY permissions_authenticated_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  public.is_active_user()
);

ALTER TABLE public.role_permissions
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.role_permissions
FROM anon, authenticated;

GRANT SELECT ON TABLE public.role_permissions
TO authenticated;

GRANT INSERT (role_id, permission_id)
ON public.role_permissions
TO authenticated;

GRANT DELETE ON TABLE public.role_permissions
TO authenticated;

CREATE POLICY role_permissions_admin_select
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  public.is_active_admin()
);

CREATE POLICY role_permissions_admin_insert
ON public.role_permissions
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin()
);

CREATE POLICY role_permissions_admin_delete
ON public.role_permissions
FOR DELETE
TO authenticated
USING (
  public.is_active_admin()
);

CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor TEXT;
  v_before JSONB;
  v_after JSONB;
BEGIN
  v_actor := public.current_auth_uid();

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_before := to_jsonb(OLD);
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_after := to_jsonb(NEW);
  END IF;

  IF TG_OP = 'UPDATE'
     AND (v_before - 'updated_at') = (v_after - 'updated_at') THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.audit_logs (
    actor_auth_user_id,
    target_type,
    target_id,
    action,
    before_data,
    after_data
  )
  VALUES (
    v_actor,
    TG_TABLE_NAME,
    COALESCE(v_after ->> 'id', v_before ->> 'id'),
    LOWER(TG_OP),
    v_before,
    v_after
  );

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.write_audit_log()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_role_permissions_audit
AFTER INSERT OR DELETE
ON public.role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();