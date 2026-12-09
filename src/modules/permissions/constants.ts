export const permissionModuleLabels: Record<string, string> = {
  users: "用户管理",
  roles: "角色管理",
  permissions: "权限管理",
  customers: "客户管理",
  agents: "代理管理",
  students: "学员管理",
  teachers: "教师管理",
  courses: "课程管理",
  lessons: "课时管理",
  finance: "财务管理",
};

// 系统中的全部权限编码
// 菜单、按钮、路由和 Service 层都只接受这里的值
export type PermissionCode =
  | "users:list"
  | "users:create"
  | "users:update"
  | "users:set_status"
  | "users:reset_password"
  | "users:assign_role"
  | "roles:list"
  | "roles:create"
  | "roles:update"
  | "roles:set_status"
  | "roles:assign_permissions"
  | "roles:assign_data_scopes"
  | "permissions:list"
  | "customers:list"
  | "customers:create"
  | "customers:update"
  | "customers:delete";