import { useRef, useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import {
  Ban,
  CheckCircle2,
  Copy,
  KeyRound,
  Pencil,
  Users,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import RowActionsMenu from "@/components/common/RowActionsMenu";

import { Button } from "@/components/ui/button";

import { BUSINESS_USER_STATUS } from "@/modules/users/constants";

import { usePermissions } from "@/contexts/PermissionContext";

import AssignUserRolesSheet from "@/modules/users/components/AssignUserRolesSheet";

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

  const { can } = usePermissions();

  // 菜单触发按钮的引用，弹窗关闭后把焦点还给它
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  // 等待确认的状态操作
  const [statusAction, setStatusAction] =
    useState<UserStatusAction | null>(null);

  // 状态操作是否正在执行
  const [changing, setChanging] = useState(false);

  // 重置密码弹窗是否打开
  const [resetOpen, setResetOpen] = useState(false);

  // 分配角色抽屉是否打开
  const [assignRoleOpen, setAssignRoleOpen] = useState(false);

  const isDisable = statusAction === "disable";

  const isPending =
    user.status === BUSINESS_USER_STATUS.PENDING;

  // 启用或禁用用户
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

  // 重置用户密码
  async function handleResetPassword(password: string) {
    try {
      const result = await resetUserPassword(
        user.id,
        password
      );

      toast.success(result.message);

      // 成功后关闭弹窗
      setResetOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "密码重置失败"
      );
    }
  }

  // 复制用户邮箱
  function handleCopyEmail() {
    void navigator.clipboard.writeText(user.email).then(
      () => toast.success("邮箱已复制"),
      () => toast.error("复制失败，请检查浏览器权限")
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        {/* 高频操作：有编辑权限才显示 */}
        {can("users:update") && (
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
        )}

        {/* 其余操作：统一收纳到更多菜单 */}
        <RowActionsMenu
          triggerRef={menuTriggerRef}
          disabled={changing}
          actions={[
            // 角色类
            {
              key: "assign-role",
              label: "分配角色",
              icon: Users,
              hidden: !can("users:assign_role"),
              onSelect: () => setAssignRoleOpen(true),
            },
            // 状态类
            {
              key: "disable",
              label: "禁用用户",
              icon: Ban,
              destructive: true,
              separatorBefore: true,
              hidden:
                !can("users:set_status") ||
                user.status !== BUSINESS_USER_STATUS.ACTIVE,
              onSelect: () => setStatusAction("disable"),
            },
            {
              key: "enable",
              label: "启用用户",
              icon: CheckCircle2,
              hidden:
                !can("users:set_status") ||
                user.status !== BUSINESS_USER_STATUS.DISABLED,
              onSelect: () => setStatusAction("enable"),
            },
            // 账号类：待开通用户尚未绑定认证账号，暂时不能用
            {
              key: "reset-password",
              label: isPending
                ? "重置密码（等待账号绑定）"
                : "重置密码",
              icon: KeyRound,
              hidden: !can("users:reset_password"),
              disabled: isPending,
              onSelect: () => setResetOpen(true),
            },
            // 工具类：所有状态都可以用
            {
              key: "copy-email",
              label: "复制邮箱",
              icon: Copy,
              separatorBefore: true,
              onSelect: handleCopyEmail,
            },
          ]}
        />
      </div>

      {/* 弹窗和菜单平级，不能放进菜单内容里 */}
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
        finalFocus={menuTriggerRef}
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
        finalFocus={menuTriggerRef}
        onOpenChange={setResetOpen}
        onSubmit={handleResetPassword}
      />

      <AssignUserRolesSheet
        open={assignRoleOpen}
        userId={user.id}
        userName={user.name}
        onOpenChange={setAssignRoleOpen}
        onSuccess={onChanged}
      />
    </>
  );
}