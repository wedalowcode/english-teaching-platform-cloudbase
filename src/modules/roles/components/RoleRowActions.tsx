import { useRef, useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import { Ban, CheckCircle2, KeyRound, Pencil, Users } from "lucide-react";

import { usePermissions } from "@/contexts/PermissionContext";
import ConfirmDialog from "@/components/common/ConfirmDialog";

import RowActionsMenu from "@/components/common/RowActionsMenu";

import { Button } from "@/components/ui/button";

import { changeRoleStatus } from "@/modules/roles/service";

import type { RoleListItem, RoleStatus } from "@/modules/roles/types";

type RoleRowActionsProps = {
  role: RoleListItem;
  onChanged: () => void;
};

export default function RoleRowActions({
  role,
  onChanged,
}: RoleRowActionsProps) {
  const navigate = useNavigate();
  const { can } = usePermissions();

  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  // 等待确认的目标状态
  const [nextStatus, setNextStatus] = useState<RoleStatus | null>(null);

  const [changing, setChanging] = useState(false);

  const isDisable = nextStatus === "disabled";

  async function handleConfirm() {
    if (!nextStatus) return;

    setChanging(true);

    try {
      await changeRoleStatus(role.id, nextStatus);

      toast.success(nextStatus === "disabled" ? "角色已停用" : "角色已启用");

      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "角色状态修改失败");
    } finally {
      setChanging(false);

      setNextStatus(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        {can("roles:update") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/admin/roles/${role.id}/edit`)}
          >
            <Pencil />
            编辑
          </Button>
        )}

        <RowActionsMenu
          triggerRef={menuTriggerRef}
          disabled={changing}
          actions={[
            {
              key: "members",
              label: "管理成员",
              icon: Users,
              hidden: !can("users:assign_role"),
              onSelect: () =>
                navigate(`/admin/roles/${role.id}/members`),
            },
            {
              key: "permissions",
              label: "分配权限",
              icon: KeyRound,
              hidden: !can("roles:assign_permissions"),
              onSelect: () =>
                navigate(`/admin/roles/${role.id}/permissions`),
            },
            {
              key: "disable",
              // 内置角色永远不能停用，显示为禁用并写明原因
              label: role.is_system
                ? "停用角色（内置角色不可停用）"
                : "停用角色",
              icon: Ban,
              destructive: true,
              separatorBefore: true,
              disabled: role.is_system,
              hidden:
                !can("roles:set_status") ||
                role.status !== "active",
              onSelect: () => setNextStatus("disabled"),
            },
            {
              key: "enable",
              label: "启用角色",
              icon: CheckCircle2,
              hidden:
                !can("roles:set_status") ||
                role.status !== "disabled",
              onSelect: () => setNextStatus("active"),
            },
          ]}
        />
      </div>

      {/* 弹窗和菜单平级，不能放进菜单内容里 */}
      <ConfirmDialog
        open={nextStatus !== null}
        title={isDisable ? "停用角色" : "启用角色"}
        description={
          isDisable
            ? `确定要停用角色「${role.name}」吗？停用后，该角色将不再授予任何权限，已经分配的用户记录会保留。`
            : `确定要启用角色「${role.name}」吗？启用后，该角色的授权立即恢复。`
        }
        confirmText={isDisable ? "确认停用" : "确认启用"}
        destructive={isDisable}
        loading={changing}
        finalFocus={menuTriggerRef}
        onOpenChange={(open) => {
          if (!open && !changing) {
            setNextStatus(null);
          }
        }}
        onConfirm={() => void handleConfirm()}
      />
    </>
  );
}
