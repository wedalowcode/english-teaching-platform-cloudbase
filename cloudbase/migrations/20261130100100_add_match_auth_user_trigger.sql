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

DROP TRIGGER IF EXISTS trg_match_auth_user_on_insert
ON public.users;

CREATE TRIGGER trg_match_auth_user_on_insert
BEFORE INSERT ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.match_auth_user_on_insert();