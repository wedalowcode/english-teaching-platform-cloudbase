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