CREATE OR REPLACE FUNCTION public.save_role_permissions(
  p_role_id UUID,
  p_add_ids UUID[],
  p_remove_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_add_ids UUID[];
  v_remove_ids UUID[];
BEGIN
  -- 1. 检查当前操作者是否有权限
  IF NOT public.is_active_admin()
     OR NOT public.has_permission('roles:assign_permissions') THEN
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

  -- 9. 删除本次明确要求移除的关联
  DELETE FROM public.role_permissions
  WHERE role_id = p_role_id
    AND permission_id = ANY(v_remove_ids);

  -- 10. 只插入本次新增的关联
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

-- 只允许 authenticated 调用
REVOKE ALL ON FUNCTION
  public.save_role_permissions(UUID, UUID[], UUID[])
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.save_role_permissions(UUID, UUID[], UUID[])
TO authenticated;