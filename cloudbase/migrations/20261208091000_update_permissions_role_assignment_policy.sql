-- 第17篇：权限目录的读取策略改为只依赖权限点
-- 不修改已执行过的 20261208012304 迁移，通过 DROP + CREATE 覆盖旧策略

DROP POLICY IF EXISTS permissions_role_assignment_select
ON public.permissions;

CREATE POLICY permissions_role_assignment_select
ON public.permissions
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_permission('roles:assign_permissions'))
);
