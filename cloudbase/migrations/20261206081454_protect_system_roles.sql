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

CREATE TRIGGER trg_roles_protect_system
BEFORE UPDATE OR DELETE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_system_roles();