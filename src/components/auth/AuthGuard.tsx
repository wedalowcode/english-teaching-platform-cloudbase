import { Navigate, Outlet } from "react-router";

import { useAuth } from "@/contexts/AuthContext";

import {
  useBusinessUser,
} from "@/contexts/BusinessUserContext";

import { BUSINESS_USER_STATUS } from "@/modules/users/constants";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Skeleton } from "@/components/ui/skeleton";

import PageLoading from "@/components/common/PageLoading";

export function GuestOnly() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
}

export function RequireAuth() {
  const {
    user,
    loading: authLoading,
    signOut,
  } = useAuth();

  const {
    businessUser,
    result,
    loading: businessLoading,
    error,
  } = useBusinessUser();

  // 已登录，但业务账号检查还没有结果，也没有报错，都视为加载中
  if (
    authLoading ||
    (user && (businessLoading || (!result && !error)))
  ) {
    return (
      <div className="p-8">
        <PageLoading />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (error) {
    return (
      <AccountMessage
        title="账号状态检查失败"
        description="暂时无法验证业务账号，请稍后重试。"
        onSignOut={signOut}
      />
    );
  }

  if (result === "not_found") {
    return (
      <AccountMessage
        title="账号尚未开通"
        description="系统中没有找到对应的业务用户信息，请联系管理员。"
        onSignOut={signOut}
      />
    );
  }

  if (result === "account_conflict") {
    return (
      <AccountMessage
        title="账号绑定异常"
        description="当前邮箱对应的业务账号已绑定其他认证账号，请联系管理员处理。"
        onSignOut={signOut}
      />
    );
  }

  if (result === "email_not_verified") {
    return (
      <AccountMessage
        title="邮箱尚未验证"
        description="请完成邮箱验证后重新登录。"
        onSignOut={signOut}
      />
    );
  }

  if (businessUser?.status === BUSINESS_USER_STATUS.DISABLED) {
    return (
      <AccountMessage
        title="账号已停用"
        description="当前账号已被管理员停用，如有疑问请联系管理员。"
        onSignOut={signOut}
      />
    );
  }

  if (
    !businessUser ||
    businessUser.status !== BUSINESS_USER_STATUS.ACTIVE
  ) {
    return (
      <AccountMessage
        title="账号暂不可用"
        description="当前账号尚未开通业务系统使用资格，请联系管理员。"
        onSignOut={signOut}
      />
    );
  }

  return <Outlet />;
}

function AccountMessage({
  title,
  description,
  onSignOut,
}: {
  title: string;
  description: string;
  onSignOut: () => Promise<void>;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{title}</CardTitle>

          <CardDescription>
            {description}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button
            className="w-full"
            onClick={() => void onSignOut()}
          >
            退出登录
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}