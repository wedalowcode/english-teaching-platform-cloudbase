import type { BusinessUserStatus } from "./constants";

// 当前登录用户同步后的业务资料
export type BusinessUser = {
  id: string;
  name: string;
  email: string;
  status: BusinessUserStatus;
};

// 一次 RPC 同时完成：同步业务账号、读取权限码、判断是否有有效角色
export type AppSessionResult =
  | {
      result: "matched";
      user: BusinessUser;
      permissionCodes: string[];
      hasRole: boolean;
    }
  | {
      result:
        | "not_found"
        | "account_conflict"
        | "email_not_verified"
        | "unauthorized";
      user?: never;
      permissionCodes?: never;
      hasRole?: never;
    };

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

export type AdminUserActionResult = {
  success: boolean;
  // 云函数返回的稳定错误码，成功时为 OK
  code?: string;
  message: string;
};
