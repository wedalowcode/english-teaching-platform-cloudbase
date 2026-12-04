import { useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import {
  Ban,
  CheckCircle2,
  KeyRound,
  Pencil,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import { Button } from "@/components/ui/button";

import { BUSINESS_USER_STATUS } from "@/lib/business-user";

import ResetPasswordDialog from "@/modules/users/components/ResetPasswordDialog";

import {
  changeUserStatus,
  resetUserPassword,
} from "@/modules/users/service";

import type {
  UserListItem,
  UserStatusAction,
} from "@/modules/users/types";

type UserRowActionsProps = {
  user: UserListItem;
  // 用户状态等数据发生变化后，通知列表重新加载
  onChanged: () => void;
};

export default function UserRowActions({
  user,
  onChanged,
}: UserRowActionsProps) {
  const navigate = useNavigate();

  // 等待确认的状态操作
  const [statusAction, setStatusAction] =
    useState<UserStatusAction | null>(null);

  // 状态操作是否正在执行
  const [changing, setChanging] = useState(false);

  // 重置密码弹窗是否打开
  const [resetOpen, setResetOpen] = useState(false);

  const isDisable = statusAction === "disable";

  const isPending =
    user.status === BUSINESS_USER_STATUS.PENDING;

  async function handleConfirmStatus() {
    if (!statusAction) return;

    setChanging(true);

    try {
      const result = await changeUserStatus(
        user.id,
        statusAction
      );

      toast.success(result.message);

      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "操作失败"
      );
    } finally {
      setChanging(false);
      setStatusAction(null);
    }
  }

  async function handleResetPassword(password: string) {
    try {
      const result = await resetUserPassword(
        user.id,
        password
      );

      toast.success(result.message);

      // 成功后关闭弹窗；失败时保持打开，管理员可以重新提交
      setResetOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "密码重置失败"
      );
    }
  }

  function handleCopyEmail() {
    void navigator.clipboard.writeText(user.email).then(
      () => toast.success("邮箱已复制"),
      () => toast.error("复制失败，请检查浏览器权限")
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            navigate(`/admin/users/${user.id}/edit`)
          }
        >
          <Pencil />
          编辑
        </Button>

        {user.status === BUSINESS_USER_STATUS.ACTIVE && (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setStatusAction("disable")}
          >
            <Ban />
            {changing ? "处理中..." : "禁用"}
          </Button>
        )}

        {user.status === BUSINESS_USER_STATUS.DISABLED && (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setStatusAction("enable")}
          >
            <CheckCircle2 />
            {changing ? "处理中..." : "启用"}
          </Button>
        )}

        {isPending ? (
          <span className="px-2 text-xs text-muted-foreground">
            等待账号绑定
          </span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            disabled={changing}
            onClick={() => setResetOpen(true)}
          >
            <KeyRound />
            重置密码
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopyEmail}
        >
          复制邮箱
        </Button>
      </div>

      <ConfirmDialog
        open={statusAction !== null}
        title={isDisable ? "禁用用户" : "启用用户"}
        description={
          isDisable
            ? `确定要禁用用户「${user.name}」吗？禁用后，该用户将无法登录英语教学平台。`
            : `确定要启用用户「${user.name}」吗？启用后，该用户可以重新登录英语教学平台。`
        }
        confirmText={isDisable ? "确认禁用" : "确认启用"}
        destructive={isDisable}
        loading={changing}
        onOpenChange={(open) => {
          if (!open && !changing) {
            setStatusAction(null);
          }
        }}
        onConfirm={() => void handleConfirmStatus()}
      />

      <ResetPasswordDialog
        open={resetOpen}
        userName={user.name}
        onOpenChange={setResetOpen}
        onSubmit={handleResetPassword}
      />
    </>
  );
}