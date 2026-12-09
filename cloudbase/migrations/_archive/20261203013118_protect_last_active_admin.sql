CREATE OR REPLACE FUNCTION public.protect_last_active_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 只处理“有效管理员”被取消管理员标记，或者不再是 active 的情况
  IF OLD.is_admin IS TRUE
     AND OLD.status = 'active'
     AND (
       NEW.is_admin IS NOT TRUE
       OR NEW.status <> 'active'
     ) THEN

    -- 锁定所有有效管理员的记录，让并发的操作排队执行
    PERFORM 1
    FROM public.users
    WHERE is_admin IS TRUE
      AND status = 'active'
    ORDER BY id
    FOR UPDATE;

    -- 锁定之后，再确认是否还有其他有效管理员
    IF NOT EXISTS (
      SELECT 1
      FROM public.users
      WHERE is_admin IS TRUE
        AND status = 'active'
        AND id <> OLD.id
    ) THEN
      RAISE EXCEPTION 'LAST_ACTIVE_ADMIN';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_protect_last_active_admin
BEFORE UPDATE OF status, is_admin ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_last_active_admin();