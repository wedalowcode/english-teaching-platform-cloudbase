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