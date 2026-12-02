import { Navigate, Route, Routes } from "react-router";

import AdminLayout from "@/components/layout/AdminLayout";

import DashboardPage from "@/pages/admin/DashboardPage";

import ModulePlaceholder from "@/pages/admin/ModulePlaceholder";

import LoginPage from "@/pages/auth/LoginPage";

import RegisterPage from "@/pages/auth/RegisterPage";

import UserListPage from "@/pages/admin/users/UserListPage";

import UserCreatePage from "@/pages/admin/users/UserCreatePage";

import { GuestOnly, RequireAuth } from "@/components/auth/AuthGuard";

import { Toaster } from "@/components/ui/sonner";

import UserEditPage from "@/pages/admin/users/UserEditPage";

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />

        {/* 未登录用户才能访问 */}
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />

          <Route path="/register" element={<RegisterPage />} />
        </Route>

        {/* 登录用户才能访问 */}
        <Route element={<RequireAuth />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="users" element={<UserListPage />} />
            <Route path="users/new" element={<UserCreatePage />} />
            <Route path="users/:id/edit" element={<UserEditPage />} />
            <Route
              path="customers"
              element={
                <ModulePlaceholder
                  title="客户管理"
                  description="管理平台客户资料和跟进记录"
                />
              }
            />

            <Route
              path="agents"
              element={
                <ModulePlaceholder
                  title="代理管理"
                  description="管理合作代理及代理业务"
                />
              }
            />

            <Route
              path="students"
              element={
                <ModulePlaceholder
                  title="学员管理"
                  description="管理学员档案和学习信息"
                />
              }
            />

            <Route
              path="teachers"
              element={
                <ModulePlaceholder
                  title="教师管理"
                  description="管理教师资料和教学安排"
                />
              }
            />

            <Route
              path="courses"
              element={
                <ModulePlaceholder
                  title="课程管理"
                  description="管理课程内容和课程安排"
                />
              }
            />

            <Route
              path="lessons"
              element={
                <ModulePlaceholder
                  title="课时管理"
                  description="管理课程课时和上课记录"
                />
              }
            />

            <Route
              path="finance"
              element={
                <ModulePlaceholder
                  title="财务管理"
                  description="管理平台收入、支出和结算"
                />
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>

      <Toaster position="top-center" richColors />
    </>
  );
}
