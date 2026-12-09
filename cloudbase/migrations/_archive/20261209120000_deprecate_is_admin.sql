-- 第18/19篇后续：明确废弃 is_admin
-- 授权判断统一由 user_roles + role_permissions 决定，
-- is_admin 仅保留为历史数据字段，不再返回给前端，也不参与授权。

COMMENT ON COLUMN public.users.is_admin IS
  '已废弃：授权统一使用 user_roles + role_permissions，本字段仅作历史兼容，不参与任何权限判断';

-- 会话 RPC 不再返回 is_admin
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
