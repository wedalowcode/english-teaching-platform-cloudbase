-- 基线 05：系统种子（可重复执行）
-- 依赖：20260101000003_policies.sql
-- 说明：
--   1. 只创建系统角色、权限目录和超级管理员的角色权限
--   2. 不绑定任何具体账号为超级管理员（见 README 的后置绑定步骤）

-- 系统内置角色
INSERT INTO public.roles (code, name, description, is_system)
VALUES
  ('super_admin', '超级管理员', '管理整个系统，拥有全部权限', TRUE),
  ('education', '教务', '负责客户、学员和课程安排', TRUE),
  ('teacher', '教师', '负责教学任务和上课记录', TRUE),
  ('agent', '代理', '负责客户拓展和转化', TRUE),
  ('finance', '财务', '负责收入、课时和结算', TRUE),
  ('parent', '家长', '查看孩子的学习情况', TRUE)
ON CONFLICT DO NOTHING;

-- 权限目录
INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order,
  status
)
VALUES
  ('users:list', '查看用户', '查看系统用户列表和用户资料', 'users', 10, 'active'),
  ('users:create', '新增用户', '创建系统用户', 'users', 20, 'active'),
  ('users:update', '修改用户', '修改用户基本资料', 'users', 30, 'active'),
  ('users:set_status', '修改用户状态', '启用或停用用户', 'users', 40, 'active'),
  ('users:reset_password', '重置密码', '管理员重置用户登录密码', 'users', 50, 'active'),
  ('users:assign_role', '分配用户角色', '为用户添加或移除角色', 'users', 60, 'active'),
  ('roles:list', '查看角色', '查看系统角色列表', 'roles', 10, 'active'),
  ('roles:create', '新增角色', '创建自定义角色', 'roles', 20, 'active'),
  ('roles:update', '修改角色', '修改角色名称和描述', 'roles', 30, 'active'),
  ('roles:set_status', '修改角色状态', '启用或停用角色', 'roles', 40, 'active'),
  ('roles:assign_permissions', '分配角色权限', '为角色添加或移除功能权限', 'roles', 50, 'active'),
  ('roles:assign_data_scopes', '分配角色数据权限', '配置角色在各业务模块中的数据访问范围', 'roles', 60, 'active'),
  ('permissions:list', '查看权限目录', '读取系统已经登记的权限定义', 'permissions', 10, 'active')
ON CONFLICT DO NOTHING;

-- 超级管理员默认拥有全部权限
-- 新增权限时 trg_permissions_grant_super_admin 会自动补齐，
-- 这里再显式回填一次，保证基线可重复执行
INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;
