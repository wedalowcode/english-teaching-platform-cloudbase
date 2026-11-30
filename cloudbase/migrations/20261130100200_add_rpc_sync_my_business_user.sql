CREATE OR REPLACE FUNCTION public.rpc_sync_my_business_user()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid TEXT;
  v_email TEXT;
  v_confirmed_at TIMESTAMPTZ;
  v_user public.users%ROWTYPE;
BEGIN
  -- 只允许正式登录用户调用
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RETURN jsonb_build_object(
      'result', 'unauthorized'
    );
  END IF;

  -- 获取当前认证用户身份
  v_uid := auth.uid()::text;

  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'result', 'unauthorized'
    );
  END IF;

  -- 从认证系统读取当前用户邮箱及验证时间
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

  IF FOUND THEN

    RETURN jsonb_build_object(
      'result', 'matched',
      'user', jsonb_build_object(
        'id', v_user.id,
        'name', v_user.name,
        'email', v_user.email,
        'status', v_user.status
      )
    );
  END IF;

  -- 根据已验证邮箱查找业务用户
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

  RETURN jsonb_build_object(
    'result', 'matched',
    'user', jsonb_build_object(
      'id', v_user.id,
      'name', v_user.name,
      'email', v_user.email,
      'status', v_user.status
    )
  );
END;
$$;

-- 不允许匿名用户或 PUBLIC 调用
REVOKE EXECUTE ON FUNCTION
public.rpc_sync_my_business_user()
FROM PUBLIC, anon;

-- 只允许登录用户执行
GRANT EXECUTE ON FUNCTION
public.rpc_sync_my_business_user()
TO authenticated;