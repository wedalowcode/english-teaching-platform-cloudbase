import { useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import {
  Pencil,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import RowActionsMenu from "@/components/common/RowActionsMenu";

import { usePermissions } from "@/contexts/PermissionContext";

import {
  deleteCustomer,
} from "@/modules/customers/service";

import type {
  CustomerListItem,
} from "@/modules/customers/types";

type CustomerRowActionsProps = {
  customer: CustomerListItem;

  onChanged: () => void;
};

export default function CustomerRowActions({
  customer,
  onChanged,
}: CustomerRowActionsProps) {
  const navigate = useNavigate();

  const { can } = usePermissions();

  const [deleteOpen, setDeleteOpen] = useState(false);

  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);

    try {
      await deleteCustomer(customer.id);

      toast.success("客户删除成功");

      setDeleteOpen(false);

      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "客户删除失败"
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        {can("customers:update") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              navigate(
                `/admin/customers/${customer.id}/edit`
              )
            }
          >
            <Pencil />
            编辑
          </Button>
        )}

        <RowActionsMenu
          actions={[
            {
              key: "delete",
              label: "删除客户",
              icon: Trash2,
              destructive: true,
              hidden: !can("customers:delete"),
              onSelect: () => setDeleteOpen(true),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="删除客户"
        description={`确定删除客户「${customer.name}」吗？删除后客户资料将无法恢复。`}
        confirmText="确认删除"
        destructive
        loading={deleting}
        onOpenChange={setDeleteOpen}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}