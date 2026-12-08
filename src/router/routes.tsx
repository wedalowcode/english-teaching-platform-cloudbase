import { lazy } from "react";

import { Navigate, type RouteObject } from "react-router";

import AdminLayout from "@/components/layout/AdminLayout";

import { GuestOnly, RequireAuth } from "@/components/auth/AuthGuard";
import RequirePermission from "@/components/auth/RequirePermission";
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
            element: <UserListPage />,
          },
          {
            path: "users/new",
            element: <UserCreatePage />,
          },
          {
            path: "users/:id/edit",
            element: <UserEditPage />,
          },
          {
            path: "roles",
            element: <RoleListPage />,
          },

          {
            path: "roles/new",
            element: <RoleCreatePage />,
          },

          {
            path: "roles/:id/edit",
            element: <RoleEditPage />,
          },

          {
            path: "roles/:id/members",
            element: <RoleMembersPage />,
          },
          {
            path: "roles/:id/permissions",
            element: (
              <RequirePermission code="roles:assign_permissions">
                <RolePermissionsPage />
              </RequirePermission>
            ),
          },
          {
            path: "customers",
            element: (
              <ModulePlaceholder
                title="客户管理"
                description="管理平台客户资料和跟进记录"
              />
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
