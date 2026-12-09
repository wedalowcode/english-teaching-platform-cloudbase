import { lazy, type ReactNode } from "react";

import { Navigate, type RouteObject } from "react-router";

import AdminLayout from "@/components/layout/AdminLayout";

import { GuestOnly, RequireAuth } from "@/components/auth/AuthGuard";
import RequirePermission from "@/components/auth/RequirePermission";

import type { PermissionCode } from "@/modules/permissions/constants";

// 登录和注册页面
const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));

const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));

// 管理后台页面
const DashboardPage = lazy(() => import("@/pages/admin/DashboardPage"));

const ModulePlaceholder = lazy(() => import("@/pages/admin/ModulePlaceholder"));

// 用户管理页面
const UserListPage = lazy(() => import("@/pages/admin/users/UserListPage"));

const UserCreatePage = lazy(() => import("@/pages/admin/users/UserCreatePage"));

const UserEditPage = lazy(() => import("@/pages/admin/users/UserEditPage"));

// 角色管理页面
const RoleListPage = lazy(() => import("@/pages/admin/roles/RoleListPage"));

const RoleCreatePage = lazy(() => import("@/pages/admin/roles/RoleCreatePage"));

const RoleEditPage = lazy(() => import("@/pages/admin/roles/RoleEditPage"));

const RoleMembersPage = lazy(
  () => import("@/pages/admin/roles/RoleMembersPage"),
);

const RolePermissionsPage = lazy(
  () => import("@/pages/admin/roles/RolePermissionsPage"),
);

const CustomerListPage = lazy(
  () => import("@/pages/admin/customers/CustomerListPage"),
);

const CustomerCreatePage = lazy(
  () => import("@/pages/admin/customers/CustomerCreatePage"),
);

const CustomerEditPage = lazy(
  () => import("@/pages/admin/customers/CustomerEditPage"),
);

// 给路由元素套一层权限守卫，避免每条路由重复写 JSX
function guard(
  code: PermissionCode | readonly PermissionCode[],
  element: ReactNode,
) {
  return <RequirePermission code={code}>{element}</RequirePermission>;
}

// 路由配置
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Navigate to="/admin" replace />,
  },

  // 未登录用户才能访问
  {
    element: <GuestOnly />,
    children: [
      {
        path: "/login",
        element: <LoginPage />,
      },
      {
        path: "/register",
        element: <RegisterPage />,
      },
    ],
  },

  // 登录用户才能访问
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/admin",
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: "users",
            element: guard("users:list", <UserListPage />),
          },
          {
            path: "users/new",
            element: guard(["users:list", "users:create"], <UserCreatePage />),
          },
          {
            path: "users/:id/edit",
            element: guard(["users:list", "users:update"], <UserEditPage />),
          },
          {
            path: "roles",
            element: guard("roles:list", <RoleListPage />),
          },

          {
            path: "roles/new",
            element: guard(["roles:list", "roles:create"], <RoleCreatePage />),
          },

          {
            path: "roles/:id/edit",
            element: guard(["roles:list", "roles:update"], <RoleEditPage />),
          },

          {
            path: "roles/:id/members",
            element: guard(
              ["roles:list", "users:list", "users:assign_role"],
              <RoleMembersPage />,
            ),
          },
          {
            path: "roles/:id/permissions",
            element: guard(
              ["roles:list", "roles:assign_permissions"],
              <RolePermissionsPage />,
            ),
          },
          {
            path: "customers",
            element: guard("customers:list", <CustomerListPage />),
          },
          {
            path: "customers/new",
            element: guard(
              ["customers:list", "customers:create"],
              <CustomerCreatePage />,
            ),
          },
          {
            path: "customers/:id/edit",
            element: guard(
              ["customers:list", "customers:update"],
              <CustomerEditPage />,
            ),
          },
          {
            path: "agents",
            element: (
              <ModulePlaceholder
                title="代理管理"
                description="管理合作代理及代理业务"
              />
            ),
          },
          {
            path: "students",
            element: (
              <ModulePlaceholder
                title="学员管理"
                description="管理学员档案和学习信息"
              />
            ),
          },
          {
            path: "teachers",
            element: (
              <ModulePlaceholder
                title="教师管理"
                description="管理教师资料和教学安排"
              />
            ),
          },
          {
            path: "courses",
            element: (
              <ModulePlaceholder
                title="课程管理"
                description="管理课程内容和课程安排"
              />
            ),
          },
          {
            path: "lessons",
            element: (
              <ModulePlaceholder
                title="课时管理"
                description="管理课程课时和上课记录"
              />
            ),
          },
          {
            path: "finance",
            element: (
              <ModulePlaceholder
                title="财务管理"
                description="管理平台收入、支出和结算"
              />
            ),
          },
        ],
      },
    ],
  },

  // 未匹配路由
  {
    path: "*",
    element: <Navigate to="/admin" replace />,
  },
];
