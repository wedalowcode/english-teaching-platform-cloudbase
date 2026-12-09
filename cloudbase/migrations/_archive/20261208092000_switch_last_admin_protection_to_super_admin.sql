-- 第17篇：最后一个管理员保护从 is_admin 切换为 super_admin 成员关系
-- 新增迁移，不修改已执行过的历史迁移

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

DROP TRIGGER IF EXISTS trg_users_protect_last_active_admin
ON public.users;

CREATE TRIGGER trg_users_protect_last_active_super_admin
BEFORE UPDATE OF status
ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_active_super_admin();

REVOKE EXECUTE ON FUNCTION
  public.protect_last_active_super_admin()
FROM PUBLIC, anon, authenticated;
