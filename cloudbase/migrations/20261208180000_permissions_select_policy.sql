DROP POLICY IF EXISTS
  permissions_authenticated_select
ON public.permissions;

CREATE POLICY permissions_authorized_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission('permissions:list')
  )
  OR
  (
    SELECT public.has_permission('roles:assign_permissions')
  )
);
