export type RoleStatus = "active" | "disabled";

export type RoleListItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: RoleStatus;
  is_system: boolean;
  created_at: string;
};

export type RoleListParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

export type RoleListResult = {
  items: RoleListItem[];
  total: number;
};

// 编辑页面使用
export type RoleDetail = Pick<
  RoleListItem,
  "id" | "code" | "name" | "description"
>;

// 成员管理页面使用的角色摘要
export type RoleSummary = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: RoleStatus;
};

// 角色成员列表
export type RoleMemberItem = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string | null;
  status: "pending" | "active" | "disabled";
  assigned_by: string | null;
  created_at: string;
};

// 候选用户
export type RoleMemberCandidate = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: "pending" | "active" | "disabled";
  alreadyMember: boolean;
};

// 成员列表查询参数
export type RoleMemberListParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

// 成员候选列表查询参数
export type RoleMemberCandidateParams = {
  keyword: string;
  page: number;
  pageSize: number;
};

export type PermissionStatus = "active" | "disabled";

export type PermissionItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  module: string;
  sort_order: number;
  status: PermissionStatus;
};

export type RolePermissionPageData = {
  role: RoleSummary;
  permissions: PermissionItem[];
  selectedPermissionIds: string[];
};

// 用户角色分配页面使用的角色选项
export type UserRoleOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: RoleStatus;
  is_system: boolean;
};

// 用户角色分配页面数据
export type UserRoleAssignmentData = {
  roles: UserRoleOption[];
  selectedRoleIds: string[];
};

// 数据范围
export type DataScope = "none" | "own" | "all";

// 角色在某个模块的数据权限
export type RoleDataScope = {
  id: string;
  role_id: string;
  module: string;
  view_scope: DataScope;
  edit_scope: DataScope;
  created_at: string;
  updated_at: string;
};

// 保存角色数据权限时使用
export type RoleDataScopeInput = {
  module: string;
  view_scope: DataScope;
  edit_scope: DataScope;
};