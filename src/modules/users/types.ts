import type { BusinessUserStatus } from "@/lib/business-user";

export type UserListItem = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: BusinessUserStatus;
  created_at: string;
};

export type UserListParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

export type UserListResult = {
  items: UserListItem[];
  total: number;
};

// 用户详情及编辑页面使用
export type UserDetail = Pick<
  UserListItem,
  "id" | "name" | "email" | "phone"
>;

export type UserStatusAction = "enable" | "disable";

export type ChangeUserStatusResult = {
  success: boolean;
  status: BusinessUserStatus;
  message: string;
};