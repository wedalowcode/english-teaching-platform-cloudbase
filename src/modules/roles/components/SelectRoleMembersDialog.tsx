import { useEffect, useState } from "react";

import { toast } from "sonner";

import { UserRound, X } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Checkbox } from "@/components/ui/checkbox";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Card } from "@/components/ui/card";

import { Input } from "@/components/ui/input";

import { Skeleton } from "@/components/ui/skeleton";

import Pagination from "@/components/common/Pagination";

import {
  addRoleMembers,
  getRoleMemberCandidates,
} from "@/modules/roles/service";

import type {
  RoleMemberCandidate,
} from "@/modules/roles/types";

type SelectRoleMembersDialogProps = {
  open: boolean;
  roleId: string;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
};

export default function SelectRoleMembersDialog({
  open,
  roleId,
  onOpenChange,
  onSuccess,
}: SelectRoleMembersDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-4xl">
        {/* 关闭时卸载内部组件，重新打开时所有状态自动重置 */}
        {open && (
          <SelectRoleMembersContent
            roleId={roleId}
            onCancel={() => onOpenChange(false)}
            onSuccess={() => {
              onSuccess();
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SelectRoleMembersContent({
  roleId,
  onCancel,
  onSuccess,
}: {
  roleId: string;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const [keyword, setKeyword] = useState("");

  const [appliedKeyword, setAppliedKeyword] = useState("");

  const [page, setPage] = useState(1);

  const pageSize = 10;

  const [users, setUsers] = useState<RoleMemberCandidate[]>([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // 选择状态独立于当前页
  // 保存完整用户对象，跨页后仍然可以显示右侧标签
  const [selectedUsers, setSelectedUsers] =
    useState<RoleMemberCandidate[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadUsers() {
      setLoading(true);

      try {
        const result = await getRoleMemberCandidates(
          roleId,
          {
            keyword: appliedKeyword,
            page,
            pageSize,
          }
        );

        if (cancelled) return;

        setUsers(result.items);

        setTotal(result.total);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "候选用户加载失败"
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadUsers();

    return () => {
      cancelled = true;
    };
  }, [roleId, appliedKeyword, page]);

  // 当前页中可以添加的用户
  const selectableUsers = users.filter(
    (user) => !user.alreadyMember
  );

  const selectedIdSet = new Set(
    selectedUsers.map((user) => user.id)
  );

  const selectedOnCurrentPage = selectableUsers.filter(
    (user) => selectedIdSet.has(user.id)
  );

  const allChecked =
    selectableUsers.length > 0 &&
    selectedOnCurrentPage.length === selectableUsers.length;

  const someChecked =
    selectedOnCurrentPage.length > 0 && !allChecked;

  function handleSearch() {
    setPage(1);

    setAppliedKeyword(keyword.trim());
  }

  function handleClearSearch() {
    setKeyword("");

    setAppliedKeyword("");

    setPage(1);
  }

  // 全选或取消全选，只作用于当前页
  function handleSelectCurrentPage(checked: boolean) {
    setSelectedUsers((previous) => {
      const next = new Map(
        previous.map((user) => [user.id, user])
      );

      if (checked) {
        selectableUsers.forEach((user) => {
          next.set(user.id, user);
        });
      } else {
        selectableUsers.forEach((user) => {
          next.delete(user.id);
        });
      }

      return Array.from(next.values());
    });
  }

  function handleSelectUser(
    user: RoleMemberCandidate,
    checked: boolean
  ) {
    setSelectedUsers((previous) => {
      if (checked) {
        if (previous.some((item) => item.id === user.id)) {
          return previous;
        }

        return [...previous, user];
      }

      return previous.filter((item) => item.id !== user.id);
    });
  }

  function handleRemoveSelected(userId: string) {
    setSelectedUsers((previous) =>
      previous.filter((user) => user.id !== userId)
    );
  }

  async function handleSubmit() {
    if (selectedUsers.length === 0) return;

    setSubmitting(true);

    try {
      const count = await addRoleMembers(
        roleId,
        selectedUsers.map((user) => user.id)
      );

      toast.success(`成功添加 ${count} 名成员`);

      onSuccess();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "添加成员失败"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>添加角色成员</DialogTitle>

        <DialogDescription>
          选择需要加入当前角色的用户。已经加入该角色的用户不能重复选择。
        </DialogDescription>
      </DialogHeader>

      <div className="grid min-h-0 grid-cols-1 gap-4 md:grid-cols-[1.3fr_1fr]">
        {/* 左侧用户列表 */}
        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex gap-2">
            <Input
              value={keyword}
              placeholder="搜索邮箱或姓名"
              onChange={(event) =>
                setKeyword(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  handleSearch();
                }
              }}
            />

            <Button onClick={handleSearch}>
              查询
            </Button>

            <Button
              variant="outline"
              onClick={handleClearSearch}
            >
              重置
            </Button>
          </div>

          <div className="flex items-center gap-2 border-b pb-2">
            <Checkbox
              checked={allChecked}
              indeterminate={someChecked}
              disabled={
                loading || selectableUsers.length === 0
              }
              onCheckedChange={(checked) =>
                handleSelectCurrentPage(checked === true)
              }
            />

            <span className="text-sm">
              全选当前页
            </span>

            <span className="ml-auto text-xs text-muted-foreground">
              当前页 {users.length} 人
            </span>
          </div>

          <div className="max-h-80 min-h-60 space-y-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : users.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                没有找到用户
              </div>
            ) : (
              users.map((user) => {
                const checked =
                  user.alreadyMember ||
                  selectedIdSet.has(user.id);

                return (
                  <label
                    key={user.id}
                    className={`flex items-center gap-3 rounded-md border p-2 ${
                      user.alreadyMember
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:bg-muted"
                    }`}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={user.alreadyMember || submitting}
                      onCheckedChange={(value) =>
                        handleSelectUser(user, value === true)
                      }
                    />

                    <Avatar size="sm">
                      <AvatarFallback>
                        <UserRound />
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {user.email}
                      </div>

                      <div className="truncate text-xs text-muted-foreground">
                        {user.name}
                      </div>
                    </div>

                    {user.alreadyMember && (
                      <span className="text-xs text-muted-foreground">
                        已加入
                      </span>
                    )}
                  </label>
                );
              })
            )}
          </div>

          <Pagination
            page={page}
            total={total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={() => {
              // 本弹窗固定每页10条
            }}
          />
        </div>

        {/* 右侧已选用户 */}
        <Card className="min-h-0 p-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium">
              已选成员
            </span>

            <span className="text-xs text-muted-foreground">
              {selectedUsers.length} 人
            </span>
          </div>

          <div className="flex max-h-80 min-h-60 flex-wrap content-start gap-2 overflow-y-auto">
            {selectedUsers.length === 0 ? (
              <div className="w-full py-12 text-center text-sm text-muted-foreground">
                暂未选择用户
              </div>
            ) : (
              selectedUsers.map((user) => (
                <Badge
                  key={user.id}
                  variant="secondary"
                  className="h-8 max-w-full gap-2 px-3 text-sm font-normal"
                >
                  <span className="max-w-40 truncate">
                    {user.name || user.email}
                  </span>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={submitting}
                    aria-label={`移除${user.name}`}
                    className="text-muted-foreground"
                    onClick={() =>
                      handleRemoveSelected(user.id)
                    }
                  >
                    <X className="size-3" />
                  </Button>
                </Badge>
              ))
            )}
          </div>

          <p className="mt-auto pt-3 text-xs text-muted-foreground">
            翻页或搜索不会清空已经选择的用户。
          </p>
        </Card>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </Button>

        <Button
          disabled={
            submitting || selectedUsers.length === 0
          }
          onClick={() => void handleSubmit()}
        >
          {submitting
            ? "正在添加..."
            : `确定添加（${selectedUsers.length}）`}
        </Button>
      </DialogFooter>
    </>
  );
}