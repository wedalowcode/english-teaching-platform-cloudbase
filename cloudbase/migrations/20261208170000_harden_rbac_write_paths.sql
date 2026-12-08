-- 第18篇：封住权限绕过
-- 1. 超级管理员身份判断函数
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

-- 2. 目标角色是否为超级管理员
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

REVOKE ALL ON FUNCTION
  public.is_super_admin_role(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.is_super_admin_role(UUID)
TO authenticated;

-- 3. 超级管理员成员关系保护触发器
CREATE OR REPLACE FUNCTION
public.guard_super_admin_membership()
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

REVOKE EXECUTE ON FUNCTION
  public.guard_super_admin_membership()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS
  trg_user_roles_super_admin_guard
ON public.user_roles;

CREATE TRIGGER
  trg_user_roles_super_admin_guard
BEFORE INSERT OR DELETE
ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION
  public.guard_super_admin_membership();

-- 4. 更新 user_roles 的 RLS 策略
DROP POLICY IF EXISTS
  user_roles_permission_insert
ON public.user_roles;

DROP POLICY IF EXISTS
  user_roles_permission_delete
ON public.user_roles;

DROP POLICY IF EXISTS
  user_roles_admin_insert
ON public.user_roles;

DROP POLICY IF EXISTS
  user_roles_admin_delete
ON public.user_roles;

CREATE POLICY user_roles_permission_insert
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
  AND (
    NOT public.is_super_admin_role(role_id)
    OR public.is_super_admin()
  )
);

CREATE POLICY user_roles_permission_delete
ON public.user_roles
FOR DELETE
TO authenticated
USING (
  (SELECT public.has_permission('users:assign_role'))
  AND user_id IS DISTINCT FROM
    (SELECT public.current_business_user_id())
  AND (
    NOT public.is_super_admin_role(role_id)
    OR public.is_super_admin()
  )
);

-- 5. 撤销客户端对 role_permissions 的直接写入权限
REVOKE INSERT ON TABLE public.role_permissions
FROM authenticated;

REVOKE INSERT (role_id, permission_id)
ON TABLE public.role_permissions
FROM authenticated;

REVOKE DELETE ON TABLE public.role_permissions
FROM authenticated;

-- 6. 删除直接写入策略
DROP POLICY IF EXISTS
  role_permissions_admin_insert
ON public.role_permissions;

DROP POLICY IF EXISTS
  role_permissions_admin_delete
ON public.role_permissions;

DROP POLICY IF EXISTS
  role_permissions_permission_insert
ON public.role_permissions;

DROP POLICY IF EXISTS
  role_permissions_permission_delete
ON public.role_permissions;

-- 7. 重建受控查询策略
DROP POLICY IF EXISTS
  role_permissions_admin_select
ON public.role_permissions;

DROP POLICY IF EXISTS
  role_permissions_permission_select
ON public.role_permissions;

CREATE POLICY role_permissions_permission_select
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('roles:assign_permissions'))
);

GRANT SELECT ON TABLE public.role_permissions
TO authenticated;

-- 8. 将 save_role_permissions 改为 SECURITY DEFINER
ALTER FUNCTION public.save_role_permissions(
  UUID,
  UUID[],
  UUID[]
)
SECURITY DEFINER;

ALTER FUNCTION public.save_role_permissions(
  UUID,
  UUID[],
  UUID[]
)
SET search_path = pg_catalog, public, pg_temp;

REVOKE ALL ON FUNCTION
  public.save_role_permissions(
    UUID,
    UUID[],
    UUID[]
  )
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.save_role_permissions(
    UUID,
    UUID[],
    UUID[]
  )
TO authenticated;

-- 9. 角色资料与状态分别校验
CREATE OR REPLACE FUNCTION
public.check_role_update_permission()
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

REVOKE EXECUTE ON FUNCTION
  public.check_role_update_permission()
FROM PUBLIC, anon, authenticated;
