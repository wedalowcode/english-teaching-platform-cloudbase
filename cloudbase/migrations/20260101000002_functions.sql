-- 基线 03：函数、触发器与 RPC（终态）
-- 依赖：20260101000001_schema.sql
-- 说明：
--   1. 每个函数只保留最终定义，不再罗列历史补丁版本
--   2. 不包含已废弃的 is_admin 授权路径
--   3. 会话 RPC 不返回 is_admin

-- ---------------------------------------------------------------------------
-- 基础工具
-- ---------------------------------------------------------------------------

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

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.match_auth_user_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_auth_user_id VARCHAR(64);
BEGIN
  SELECT au.sub::text
  INTO v_auth_user_id
  FROM auth.users au
  WHERE LOWER(BTRIM(au.email)) =
        LOWER(BTRIM(NEW.email))
    AND au.email IS NOT NULL
  LIMIT 1;

  IF v_auth_user_id IS NOT NULL THEN
    NEW.auth_user_id := v_auth_user_id;

    IF NEW.status = 'pending' THEN
      NEW.status := 'active';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 当前用户与权限判断
-- ---------------------------------------------------------------------------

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

CREATE OR REPLACE FUNCTION public.current_business_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()::text
  LIMIT 1
$$;

REVOKE EXECUTE ON FUNCTION public.current_business_user_id()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_business_user_id()
TO authenticated;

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

REVOKE ALL ON FUNCTION public.has_permission(TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.has_permission(TEXT)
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

REVOKE ALL ON FUNCTION public.get_my_permission_codes()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_permission_codes()
TO authenticated;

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

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    public.is_active_user()
    AND EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r
        ON r.id = ur.role_id
      WHERE ur.user_id =
        public.current_business_user_id()
        AND r.code = 'super_admin'
        AND r.status = 'active'
    );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_super_admin()
TO authenticated;

CREATE OR REPLACE FUNCTION public.is_super_admin_role(
  p_role_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.roles
    WHERE id = p_role_id
      AND code = 'super_admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin_role(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_super_admin_role(UUID)
TO authenticated;

-- ---------------------------------------------------------------------------
-- 保护性触发器函数
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.protect_system_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 内置角色不能删除
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_system THEN
      RAISE EXCEPTION 'SYSTEM_ROLE_PROTECTED';
    END IF;

    RETURN OLD;
  END IF;

  -- 内置角色的编码、状态和内置标记不能修改
  IF OLD.is_system
     AND (
       NEW.code IS DISTINCT FROM OLD.code
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.is_system IS DISTINCT FROM OLD.is_system
     ) THEN
    RAISE EXCEPTION 'SYSTEM_ROLE_PROTECTED';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_last_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- 只处理超级管理员角色
  IF OLD.role_id = (
    SELECT id
    FROM public.roles
    WHERE code = 'super_admin'
  ) THEN

    -- 锁定超级管理员关联的用户和关联记录
    -- 统一排序，减少并发操作发生死锁的机会
    PERFORM u.id, ur.id
    FROM public.user_roles ur
    JOIN public.users u ON u.id = ur.user_id
    WHERE ur.role_id = OLD.role_id
    ORDER BY u.id, ur.id
    FOR UPDATE OF u, ur;

    -- 如果当前删除的用户是有效超级管理员，
    -- 并且没有其他有效超级管理员，则拒绝删除
    IF EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = OLD.user_id
        AND status = 'active'
        AND auth_user_id IS NOT NULL
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.users u ON u.id = ur.user_id
      WHERE ur.role_id = OLD.role_id
        AND ur.user_id <> OLD.user_id
        AND u.status = 'active'
        AND u.auth_user_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'LAST_SUPER_ADMIN';
    END IF;

  END IF;

  RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_last_super_admin()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.protect_last_active_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_super_admin_role_id UUID;
BEGIN
  IF OLD.status = 'active'
     AND NEW.status <> 'active' THEN

    SELECT id
    INTO v_super_admin_role_id
    FROM public.roles
    WHERE code = 'super_admin';

    IF EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = OLD.id
        AND ur.role_id = v_super_admin_role_id
    ) THEN

      PERFORM u.id
      FROM public.users u
      JOIN public.user_roles ur
        ON ur.user_id = u.id
      WHERE ur.role_id = v_super_admin_role_id
        AND u.status = 'active'
        AND u.auth_user_id IS NOT NULL
      ORDER BY u.id
      FOR UPDATE OF u;

      IF NOT EXISTS (
        SELECT 1
        FROM public.users u
        JOIN public.user_roles ur
          ON ur.user_id = u.id
        WHERE ur.role_id = v_super_admin_role_id
          AND u.id <> OLD.id
          AND u.status = 'active'
          AND u.auth_user_id IS NOT NULL
      ) THEN
        RAISE EXCEPTION 'LAST_SUPER_ADMIN';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_last_active_super_admin()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_super_admin_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN

    IF public.is_super_admin_role(NEW.role_id)
       AND NOT public.is_super_admin() THEN

      RAISE EXCEPTION
        'SUPER_ADMIN_ASSIGN_FORBIDDEN';

    END IF;

    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN

    IF public.is_super_admin_role(OLD.role_id)
       AND NOT public.is_super_admin() THEN

      RAISE EXCEPTION
        'SUPER_ADMIN_REMOVE_FORBIDDEN';

    END IF;

    RETURN OLD;

  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_super_admin_membership()
FROM PUBLIC, anon, authenticated;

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

REVOKE EXECUTE ON FUNCTION public.protect_super_admin_permissions()
FROM PUBLIC, anon, authenticated;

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

REVOKE EXECUTE ON FUNCTION public.grant_permission_to_super_admin()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_role_update_permission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN

  -- 状态发生变化
  IF NEW.status IS DISTINCT FROM OLD.status THEN

    IF NOT public.has_permission('roles:set_status') THEN
      RAISE EXCEPTION 'ROLE_SET_STATUS_FORBIDDEN';
    END IF;

  END IF;

  -- 名称或描述发生变化
  IF NEW.name IS DISTINCT FROM OLD.name
     OR NEW.description IS DISTINCT FROM OLD.description THEN

    IF NOT public.has_permission('roles:update') THEN
      RAISE EXCEPTION 'ROLE_UPDATE_FORBIDDEN';
    END IF;

  END IF;

  RETURN NEW;

END;
$$;

REVOKE EXECUTE ON FUNCTION public.check_role_update_permission()
FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 审计
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 保存类 RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_role_permissions(
  p_role_id UUID,
  p_add_ids UUID[],
  p_remove_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_add_ids UUID[];
  v_remove_ids UUID[];
BEGIN
  -- 1. 检查当前操作者是否有权限
  IF NOT public.has_permission('roles:assign_permissions') THEN
    RAISE EXCEPTION 'ROLE_PERMISSION_FORBIDDEN';
  END IF;

  -- 2. 检查角色是否存在
  IF NOT EXISTS (
    SELECT 1
    FROM public.roles
    WHERE id = p_role_id
  ) THEN
    RAISE EXCEPTION 'ROLE_NOT_FOUND';
  END IF;

  -- 3. 超级管理员的权限不可修改
  IF EXISTS (
    SELECT 1
    FROM public.roles
    WHERE id = p_role_id
      AND code = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'SUPER_ADMIN_PERMISSION_PROTECTED';
  END IF;

  -- 4. 对两个数组去重
  SELECT COALESCE(
    array_agg(DISTINCT item.permission_id),
    ARRAY[]::UUID[]
  )
  INTO v_add_ids
  FROM unnest(
    COALESCE(p_add_ids, ARRAY[]::UUID[])
  ) AS item(permission_id);

  SELECT COALESCE(
    array_agg(DISTINCT item.permission_id),
    ARRAY[]::UUID[]
  )
  INTO v_remove_ids
  FROM unnest(
    COALESCE(p_remove_ids, ARRAY[]::UUID[])
  ) AS item(permission_id);

  -- 5. 限制一次提交的数量
  IF cardinality(v_add_ids) + cardinality(v_remove_ids) > 1000 THEN
    RAISE EXCEPTION 'TOO_MANY_PERMISSION_CHANGES';
  END IF;

  -- 6. 同一个权限不能同时新增和移除
  IF v_add_ids && v_remove_ids THEN
    RAISE EXCEPTION 'CONFLICTING_PERMISSION_CHANGES';
  END IF;

  -- 7. 新增权限必须存在且处于有效状态
  IF EXISTS (
    SELECT 1
    FROM unnest(v_add_ids) AS a(permission_id)
    LEFT JOIN public.permissions p
      ON p.id = a.permission_id
    WHERE p.id IS NULL
       OR p.status <> 'active'
  ) THEN
    RAISE EXCEPTION 'INVALID_OR_DISABLED_PERMISSION';
  END IF;

  -- 8. 只能新增当前操作者自己已经拥有的权限
  IF EXISTS (
    SELECT 1
    FROM unnest(v_add_ids) AS a(permission_id)
    JOIN public.permissions p
      ON p.id = a.permission_id
    WHERE NOT public.has_permission(p.code::text)
  ) THEN
    RAISE EXCEPTION 'CANNOT_GRANT_UNHELD_PERMISSION';
  END IF;

  -- 9. 校验权限依赖
  -- 最终权限集合中，任何非 list 权限都要求同模块的 list 权限同时存在
  IF EXISTS (
    WITH final_permissions AS (
      SELECT rp.permission_id
      FROM public.role_permissions rp
      WHERE rp.role_id = p_role_id
        AND rp.permission_id <> ALL (v_remove_ids)

      UNION

      SELECT a.permission_id
      FROM unnest(v_add_ids) AS a(permission_id)
    )
    SELECT 1
    FROM final_permissions fp
    JOIN public.permissions p
      ON p.id = fp.permission_id
    WHERE p.code::text <> (p.module || ':list')
      AND EXISTS (
        SELECT 1
        FROM public.permissions lp
        WHERE lp.code::text = (p.module || ':list')
      )
      AND NOT EXISTS (
        SELECT 1
        FROM final_permissions lfp
        JOIN public.permissions lp
          ON lp.id = lfp.permission_id
        WHERE lp.code::text = (p.module || ':list')
      )
  ) THEN
    RAISE EXCEPTION 'PERMISSION_DEPENDENCY_VIOLATION';
  END IF;

  -- 10. 删除本次明确要求移除的关联
  DELETE FROM public.role_permissions
  WHERE role_id = p_role_id
    AND permission_id = ANY(v_remove_ids);

  -- 11. 只插入本次新增的关联
  INSERT INTO public.role_permissions (
    role_id,
    permission_id
  )
  SELECT
    p_role_id,
    a.permission_id
  FROM unnest(v_add_ids) AS a(permission_id)
  ON CONFLICT (role_id, permission_id)
  DO NOTHING;

END;
$$;

REVOKE ALL ON FUNCTION
public.save_role_permissions(UUID, UUID[], UUID[])
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.save_role_permissions(UUID, UUID[], UUID[])
TO authenticated;

CREATE OR REPLACE FUNCTION public.save_user_roles(
  p_user_id UUID,
  p_role_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role_ids UUID[];
BEGIN

  -- 1. 检查操作权限
  IF NOT public.has_permission('users:assign_role') THEN
    RAISE EXCEPTION 'USER_ROLE_FORBIDDEN';
  END IF;

  -- 2. 禁止修改自己的角色
  IF p_user_id IS NOT DISTINCT FROM
     public.current_business_user_id() THEN

    RAISE EXCEPTION 'USER_ROLE_SELF_ASSIGN_FORBIDDEN';

  END IF;

  -- 3. 目标用户必须存在
  IF NOT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = p_user_id
  ) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 4. 去重并处理空数组
  SELECT COALESCE(
    ARRAY_AGG(DISTINCT item),
    ARRAY[]::UUID[]
  )
  INTO v_role_ids
  FROM UNNEST(
    COALESCE(p_role_ids, ARRAY[]::UUID[])
  ) AS item;

  -- 5. 检查提交的角色是否存在
  IF EXISTS (
    SELECT 1
    FROM UNNEST(v_role_ids) AS selected(role_id)
    LEFT JOIN public.roles r
      ON r.id = selected.role_id
    WHERE r.id IS NULL
  ) THEN

    RAISE EXCEPTION 'ROLE_NOT_FOUND';

  END IF;

  -- 6. 不能新增已经停用的角色
  -- 已经拥有的停用角色可以保留，也可以取消
  IF EXISTS (
    SELECT 1
    FROM UNNEST(v_role_ids) AS selected(role_id)
    JOIN public.roles r
      ON r.id = selected.role_id
    WHERE r.status = 'disabled'
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = p_user_id
          AND ur.role_id = r.id
      )
  ) THEN

    RAISE EXCEPTION 'ROLE_NOT_FOUND';

  END IF;

  -- 7. 删除不再选择的角色
  DELETE FROM public.user_roles
  WHERE user_id = p_user_id
    AND NOT (role_id = ANY(v_role_ids));

  -- 8. 插入新增的角色
  INSERT INTO public.user_roles (
    user_id,
    role_id
  )
  SELECT
    p_user_id,
    selected.role_id
  FROM UNNEST(v_role_ids) AS selected(role_id)
  ON CONFLICT (user_id, role_id)
  DO NOTHING;

END;
$$;

REVOKE ALL ON FUNCTION
public.save_user_roles(UUID, UUID[])
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.save_user_roles(UUID, UUID[])
TO authenticated;

-- ---------------------------------------------------------------------------
-- 数据范围
-- ---------------------------------------------------------------------------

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

CREATE OR REPLACE FUNCTION public.can_access_module_row(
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

-- ---------------------------------------------------------------------------
-- 登录会话 RPC（合并业务用户同步 + 权限码 + 有效角色）
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rpc_get_app_session()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid TEXT;
  v_email TEXT;
  v_user public.users%ROWTYPE;
  v_codes JSONB;
  v_has_role BOOLEAN;
BEGIN
  -- 只允许正式登录用户调用
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RETURN jsonb_build_object(
      'result', 'unauthorized'
    );
  END IF;

  v_uid := auth.uid()::text;

  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'result', 'unauthorized'
    );
  END IF;

  -- 从认证系统读取当前用户邮箱
  SELECT
    au.email
  INTO
    v_email
  FROM auth.users au
  WHERE au.sub::text = v_uid;

  IF NOT FOUND
     OR v_email IS NULL THEN

    RETURN jsonb_build_object(
      'result', 'email_not_verified'
    );
  END IF;

  -- 优先检查当前认证账号是否已经绑定
  SELECT *
  INTO v_user
  FROM public.users
  WHERE auth_user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN

    -- 根据邮箱查找业务用户
    SELECT *
    INTO v_user
    FROM public.users
    WHERE LOWER(BTRIM(email)) =
          LOWER(BTRIM(v_email))
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'result', 'not_found'
      );
    END IF;

    -- 防止一个业务用户被其他认证账号占用
    IF v_user.auth_user_id IS NOT NULL
       AND v_user.auth_user_id <> v_uid THEN

      RETURN jsonb_build_object(
        'result', 'account_conflict'
      );
    END IF;

    -- 完成账号绑定
    -- 只有 pending 才能自动变为 active
    UPDATE public.users
    SET
      auth_user_id = v_uid,
      status = CASE
        WHEN status = 'pending' THEN 'active'
        ELSE status
      END,
      updated_at = NOW()
    WHERE id = v_user.id
    RETURNING * INTO v_user;

  END IF;

  -- 有效权限码
  SELECT COALESCE(
    jsonb_agg(DISTINCT p.code::text),
    '[]'::jsonb
  )
  INTO v_codes
  FROM public.user_roles ur
  JOIN public.roles r
    ON r.id = ur.role_id
  JOIN public.role_permissions rp
    ON rp.role_id = r.id
  JOIN public.permissions p
    ON p.id = rp.permission_id
  WHERE ur.user_id = v_user.id
    AND r.status = 'active'
    AND p.status = 'active';

  -- 是否存在有效角色
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r
      ON r.id = ur.role_id
    WHERE ur.user_id = v_user.id
      AND r.status = 'active'
  )
  INTO v_has_role;

  -- 非正常状态的用户不返回任何权限
  IF v_user.status <> 'active' THEN
    v_codes := '[]'::jsonb;
    v_has_role := false;
  END IF;

  RETURN jsonb_build_object(
    'result', 'matched',
    'user', jsonb_build_object(
      'id', v_user.id,
      'name', v_user.name,
      'email', v_user.email,
      'status', v_user.status
    ),
    'permission_codes', v_codes,
    'has_role', v_has_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_app_session()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.rpc_get_app_session()
TO authenticated;

-- ---------------------------------------------------------------------------
-- 依赖函数的列默认值
-- ---------------------------------------------------------------------------

ALTER TABLE public.user_roles
ALTER COLUMN assigned_by
SET DEFAULT public.current_auth_uid();

ALTER TABLE public.role_permissions
ALTER COLUMN granted_by
SET DEFAULT public.current_auth_uid();

-- ---------------------------------------------------------------------------
-- 触发器
-- ---------------------------------------------------------------------------

-- 业务用户
CREATE TRIGGER trg_match_auth_user_on_insert
BEFORE INSERT ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.match_auth_user_on_insert();

CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_users_protect_last_active_super_admin
BEFORE UPDATE OF status
ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_active_super_admin();

-- 角色
CREATE TRIGGER trg_roles_set_updated_at
BEFORE UPDATE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_roles_protect_system
BEFORE UPDATE OR DELETE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_system_roles();

CREATE TRIGGER trg_roles_check_update_permission
BEFORE UPDATE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.check_role_update_permission();

CREATE TRIGGER trg_roles_audit
AFTER INSERT OR UPDATE OR DELETE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();

-- 用户角色关联
CREATE TRIGGER trg_user_roles_protect_last_super_admin
BEFORE DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_super_admin();

CREATE TRIGGER trg_user_roles_super_admin_guard
BEFORE INSERT OR DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.guard_super_admin_membership();

CREATE TRIGGER trg_user_roles_audit
AFTER INSERT OR DELETE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();

-- 角色权限关联
CREATE TRIGGER trg_role_permissions_protect_super_admin
BEFORE DELETE ON public.role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.protect_super_admin_permissions();

CREATE TRIGGER trg_role_permissions_audit
AFTER INSERT OR DELETE ON public.role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();

-- 权限目录
CREATE TRIGGER trg_permissions_grant_super_admin
AFTER INSERT ON public.permissions
FOR EACH ROW
EXECUTE FUNCTION public.grant_permission_to_super_admin();

-- 数据范围
CREATE TRIGGER trg_role_data_scopes_audit
AFTER INSERT OR UPDATE OR DELETE
ON public.role_data_scopes
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();
