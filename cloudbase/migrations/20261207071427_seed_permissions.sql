INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order
)
VALUES
  (
    'users:list',
    '查看用户',
    '查看系统用户列表和用户资料',
    'users',
    10
  ),
  (
    'users:create',
    '新增用户',
    '创建系统用户',
    'users',
    20
  ),
  (
    'users:update',
    '修改用户',
    '修改用户基本资料',
    'users',
    30
  ),
  (
    'users:set_status',
    '修改用户状态',
    '启用或停用用户',
    'users',
    40
  ),
  (
    'users:reset_password',
    '重置密码',
    '管理员重置用户登录密码',
    'users',
    50
  ),
  (
    'users:assign_role',
    '分配用户角色',
    '为用户添加或移除角色',
    'users',
    60
  ),
  (
    'roles:list',
    '查看角色',
    '查看系统角色列表',
    'roles',
    10
  ),
  (
    'roles:create',
    '新增角色',
    '创建自定义角色',
    'roles',
    20
  ),
  (
    'roles:update',
    '修改角色',
    '修改角色名称和描述',
    'roles',
    30
  ),
  (
    'roles:set_status',
    '修改角色状态',
    '启用或停用角色',
    'roles',
    40
  ),
  (
    'permissions:list',
    '查看权限目录',
    '读取系统已经登记的权限定义',
    'permissions',
    10
  );

  DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.roles r
      ON r.code = 'super_admin'
    WHERE u.is_admin IS TRUE
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = u.id
          AND ur.role_id = r.id
      )
  ) THEN
    RAISE EXCEPTION
      'ADMIN_USER_MISSING_SUPER_ADMIN_ROLE';
  END IF;
END;
$$;