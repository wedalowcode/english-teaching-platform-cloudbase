CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name VARCHAR(100) NOT NULL,

  phone VARCHAR(30) NOT NULL,

  wechat VARCHAR(100),

  source VARCHAR(100),

  owner_user_id UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE RESTRICT
    DEFAULT public.current_business_user_id(),

  created_by UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE RESTRICT
    DEFAULT public.current_business_user_id(),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX customers_owner_created_idx
ON public.customers (
  owner_user_id,
  created_at DESC
);

CREATE TRIGGER trg_customers_set_updated_at
BEFORE UPDATE ON public.customers
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_customers_audit
AFTER INSERT OR UPDATE OR DELETE
ON public.customers
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();

ALTER TABLE public.customers
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.customers
FROM anon, authenticated;

GRANT SELECT
ON TABLE public.customers
TO authenticated;

GRANT INSERT (
  name,
  phone,
  wechat,
  source
)
ON TABLE public.customers
TO authenticated;

GRANT UPDATE (
  name,
  phone,
  wechat,
  source
)
ON TABLE public.customers
TO authenticated;

GRANT DELETE
ON TABLE public.customers
TO authenticated;

INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order,
  status
)
VALUES
  (
    'customers:list',
    '查看客户',
    '查看客户列表和客户资料',
    'customers',
    10,
    'active'
  ),
  (
    'customers:create',
    '新增客户',
    '创建客户资料',
    'customers',
    20,
    'active'
  ),
  (
    'customers:update',
    '修改客户',
    '修改客户基本资料',
    'customers',
    30,
    'active'
  ),
  (
    'customers:delete',
    '删除客户',
    '删除客户资料',
    'customers',
    40,
    'active'
  )
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'agent'
  AND p.code IN (
    'customers:list',
    'customers:create',
    'customers:update',
    'customers:delete'
  )
ON CONFLICT DO NOTHING;

INSERT INTO public.role_data_scopes (
  role_id,
  module,
  view_scope,
  edit_scope
)
SELECT
  r.id,
  'customers',
  'own',
  'own'
FROM public.roles r
WHERE r.code = 'agent'
ON CONFLICT (role_id, module)
DO UPDATE SET
  view_scope = EXCLUDED.view_scope,
  edit_scope = EXCLUDED.edit_scope,
  updated_at = NOW();

CREATE OR REPLACE FUNCTION public.get_my_data_scope(
  p_module TEXT,
  p_action TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_scope_rank INTEGER;
BEGIN

  IF NOT public.is_active_user() THEN
    RETURN 'none';
  END IF;

  IF p_action NOT IN ('view', 'edit') THEN
    RETURN 'none';
  END IF;

  -- 超级管理员默认拥有全部数据范围，不依赖 role_data_scopes 配置
  IF public.is_super_admin() THEN
    RETURN 'all';
  END IF;

  SELECT COALESCE(
    MAX(
      CASE
        WHEN
          CASE
            WHEN p_action = 'view'
              THEN ds.view_scope
            ELSE ds.edit_scope
          END = 'all'
        THEN 2

        WHEN
          CASE
            WHEN p_action = 'view'
              THEN ds.view_scope
            ELSE ds.edit_scope
          END = 'own'
        THEN 1

        ELSE 0
      END
    ),
    0
  )
  INTO v_scope_rank
  FROM public.user_roles ur
  JOIN public.roles r
    ON r.id = ur.role_id
  LEFT JOIN public.role_data_scopes ds
    ON ds.role_id = r.id
   AND ds.module = p_module
  WHERE ur.user_id =
    public.current_business_user_id()
    AND r.status = 'active';

  RETURN CASE v_scope_rank
    WHEN 2 THEN 'all'
    WHEN 1 THEN 'own'
    ELSE 'none'
  END;

END;
$$;

REVOKE ALL ON FUNCTION
public.get_my_data_scope(TEXT, TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.get_my_data_scope(TEXT, TEXT)
TO authenticated;

CREATE POLICY customers_select_policy
ON public.customers
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:list'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'view',
    owner_user_id
  )
);

CREATE POLICY customers_insert_policy
ON public.customers
FOR INSERT
TO authenticated
WITH CHECK (
  (
    SELECT public.has_permission(
      'customers:create'
    )
  )
  AND owner_user_id =
    public.current_business_user_id()
  AND created_by =
    public.current_business_user_id()
);

CREATE POLICY customers_update_policy
ON public.customers
FOR UPDATE
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:update'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
)
WITH CHECK (
  (
    SELECT public.has_permission(
      'customers:update'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
);

CREATE POLICY customers_delete_policy
ON public.customers
FOR DELETE
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:delete'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
);