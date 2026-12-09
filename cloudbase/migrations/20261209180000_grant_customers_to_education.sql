-- 教务角色默认拥有客户功能权限与全量数据范围

INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'education'
  AND p.code IN (
    'customers:list',
    'customers:create',
    'customers:update',
    'customers:delete'
  )
ON CONFLICT DO NOTHING;

INSERT INTO public.role_data_scopes (
  role_id,
  module,
  view_scope,
  edit_scope
)
SELECT
  r.id,
  'customers',
  'all',
  'all'
FROM public.roles r
WHERE r.code = 'education'
ON CONFLICT (role_id, module)
DO UPDATE SET
  view_scope = EXCLUDED.view_scope,
  edit_scope = EXCLUDED.edit_scope,
  updated_at = NOW();
