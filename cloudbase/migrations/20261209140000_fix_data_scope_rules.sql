-- 修正角色数据范围的两处安全问题
-- 1. 超级管理员默认拥有全部数据范围，不依赖 role_data_scopes 配置
-- 2. 收紧查看范围与修改范围的组合约束
--
-- 说明：本次采用“新增更严格约束”的方式收紧规则，不删除旧约束。
-- 旧环境原有的 role_data_scopes_edit_within_view 会被新约束完全覆盖；
-- 如需清理旧约束，请在 CloudBase 控制台手工处理。
--
-- 适用于已执行过历史迁移的环境；新建环境直接使用 20260101 基线即可。

-- 1. 收紧表级约束（幂等，可重复执行）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'role_data_scopes_scope_combination'
      AND conrelid = 'public.role_data_scopes'::regclass
  ) THEN
    ALTER TABLE public.role_data_scopes
    ADD CONSTRAINT role_data_scopes_scope_combination
    CHECK (
      (view_scope = 'none' AND edit_scope = 'none')
      OR (view_scope = 'own' AND edit_scope IN ('none', 'own'))
      OR (view_scope = 'all')
    );
  END IF;
END;
$$;

-- 2. 超级管理员的数据范围直接返回 all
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

-- 3. 保存 RPC 使用三层组合校验
CREATE OR REPLACE FUNCTION public.save_role_data_scopes(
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

  -- 当前只接入客户管理模块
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

    -- 组合约束：none 只能配 none；own 只能配 none/own；all 不受限
    IF NOT (
      (v_scope.view_scope = 'none' AND v_scope.edit_scope = 'none')
      OR (v_scope.view_scope = 'own' AND v_scope.edit_scope IN ('none', 'own'))
      OR (v_scope.view_scope = 'all')
    ) THEN
      RAISE EXCEPTION
        'INVALID_DATA_SCOPE_COMBINATION';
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
