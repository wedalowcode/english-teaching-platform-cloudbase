import { Fragment, type Ref } from "react";

import { Ellipsis, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type RowAction = {
  key: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  // 不满足显示条件时隐藏
  hidden?: boolean;
  // 暂时不能用时禁用，label 里写明原因
  disabled?: boolean;
  // 危险操作，使用危险样式
  destructive?: boolean;
  // 在这一项之前增加分隔线
  separatorBefore?: boolean;
};

type RowActionsMenuProps = {
  actions: RowAction[];
  // 禁用整个菜单的触发按钮，例如某个操作正在执行时
  disabled?: boolean;
  // 触发按钮的无障碍名称
  label?: string;
  // 触发按钮的引用，用于弹窗关闭后的焦点返回
  triggerRef?: Ref<HTMLButtonElement>;
};

export default function RowActionsMenu({
  actions,
  disabled = false,
  label = "更多操作",
  triggerRef,
}: RowActionsMenuProps) {
  const visibleActions = actions.filter(
    (action) => !action.hidden
  );

  // 没有可用的操作时，不显示菜单
  if (visibleActions.length === 0) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        disabled={disabled}
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        {visibleActions.map((action, index) => {
          const Icon = action.icon;

          return (
            <Fragment key={action.key}>
              {action.separatorBefore && index > 0 && (
                <DropdownMenuSeparator />
              )}

              <DropdownMenuItem
                variant={
                  action.destructive ? "destructive" : "default"
                }
                disabled={action.disabled}
                onClick={action.onSelect}
              >
                {Icon && <Icon />}

                {action.label}
              </DropdownMenuItem>
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}