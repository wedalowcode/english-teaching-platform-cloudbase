-- 第19篇：数据权限管理
-- 角色在各业务模块中的数据访问范围（查看 / 修改）。

CREATE TABLE public.role_data_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  role_id UUID NOT NULL
    REFERENCES public.roles(id)
    ON DELETE CASCADE,

  module VARCHAR(50) NOT NULL,

  view_scope VARCHAR(10) NOT NULL DEFAULT 'none'
    CHECK (
      view_scope IN ('none', 'own', 'all')
    ),

  edit_scope VARCHAR(10) NOT NULL DEFAULT 'none'
    CHECK (
      edit_scope IN ('none', 'own', 'all')
    ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT role_data_scopes_role_module_uq
    UNIQUE (role_id, module),

  -- 修改范围不能超过查看范围
  CONSTRAINT role_data_scopes_edit_within_view
    CHECK (
      view_scope = 'all'
      OR edit_scope IN ('none', 'own')
    )
);

CREATE INDEX role_data_scopes_module_idx
ON public.role_data_scopes (module);

-- 配置表只允许查询，写入统一走受控 RPC
ALTER TABLE public.role_data_scopes
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.role_data_scopes
FROM anon, authenticated;

GRANT SELECT ON TABLE public.role_data_scopes
TO authenticated;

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

-- 登记数据权限配置功能权限
INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order
)
VALUES (
  'roles:assign_data_scopes',
  '分配角色数据权限',
  '配置角色在各业务模块中的数据访问范围',
  'roles',
  50
)
ON CONFLICT DO NOTHING;

-- 超级管理员默认拥有该权限
INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
JOIN public.permissions p
  ON p.code = 'roles:assign_data_scopes'
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

-- 计算当前用户在指定模块的数据范围
-- 多个有效角色之间取并集：all > own > none
CREATE OR REPLACE FUNCTION
public.get_my_data_scope(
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

-- 判断当前用户能否访问某个模块中的某条记录
CREATE OR REPLACE FUNCTION
public.can_access_module_row(
  p_module TEXT,
  p_action TEXT,
  p_owner_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN public.get_my_data_scope(
      p_module,
      p_action
    ) = 'all'
    THEN TRUE

    WHEN public.get_my_data_scope(
      p_module,
      p_action
    ) = 'own'
    THEN p_owner_user_id =
      public.current_business_user_id()

    ELSE FALSE
  END;
$$;

REVOKE ALL ON FUNCTION
public.can_access_module_row(TEXT, TEXT, UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.can_access_module_row(TEXT, TEXT, UUID)
TO authenticated;

-- 保存角色数据范围：客户端没有写权限，只能通过该 RPC
CREATE OR REPLACE FUNCTION
public.save_role_data_scopes(
  p_role_id UUID,
  p_scopes JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role_code TEXT;
  v_scope RECORD;
BEGIN

  IF NOT public.has_permission(
    'roles:assign_data_scopes'
  ) THEN
    RAISE EXCEPTION
      'ROLE_ASSIGN_DATA_SCOPES_FORBIDDEN';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION
      'USER_NOT_ACTIVE';
  END IF;

  IF jsonb_typeof(p_scopes)
     IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION
      'INVALID_DATA_SCOPE_FORMAT';
  END IF;

  SELECT code
  INTO v_role_code
  FROM public.roles
  WHERE id = p_role_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'ROLE_NOT_FOUND';
  END IF;

  -- 超级管理员的数据范围不允许通过普通配置修改
  IF v_role_code = 'super_admin' THEN
    RAISE EXCEPTION
      'SUPER_ADMIN_DATA_SCOPE_PROTECTED';
  END IF;

  -- 本篇先只接入客户管理模块
  FOR v_scope IN
    SELECT *
    FROM jsonb_to_recordset(p_scopes)
    AS x(
      module TEXT,
      view_scope TEXT,
      edit_scope TEXT
    )
  LOOP

    IF v_scope.module <> 'customers' THEN
      RAISE EXCEPTION
        'DATA_SCOPE_MODULE_NOT_SUPPORTED';
    END IF;

    IF v_scope.view_scope NOT IN (
      'none', 'own', 'all'
    ) THEN
      RAISE EXCEPTION
        'INVALID_VIEW_SCOPE';
    END IF;

    IF v_scope.edit_scope NOT IN (
      'none', 'own', 'all'
    ) THEN
      RAISE EXCEPTION
        'INVALID_EDIT_SCOPE';
    END IF;

    IF v_scope.view_scope <> 'all'
       AND v_scope.edit_scope = 'all' THEN
      RAISE EXCEPTION
        'EDIT_SCOPE_EXCEEDS_VIEW_SCOPE';
    END IF;

    INSERT INTO public.role_data_scopes (
      role_id,
      module,
      view_scope,
      edit_scope,
      updated_at
    )
    VALUES (
      p_role_id,
      v_scope.module,
      v_scope.view_scope,
      v_scope.edit_scope,
      NOW()
    )
    ON CONFLICT (role_id, module)
    DO UPDATE SET
      view_scope = EXCLUDED.view_scope,
      edit_scope = EXCLUDED.edit_scope,
      updated_at = NOW();

  END LOOP;

END;
$$;

REVOKE ALL ON FUNCTION
public.save_role_data_scopes(UUID, JSONB)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.save_role_data_scopes(UUID, JSONB)
TO authenticated;

-- 数据范围变更审计
CREATE TRIGGER trg_role_data_scopes_audit
AFTER INSERT OR UPDATE OR DELETE
ON public.role_data_scopes
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();
