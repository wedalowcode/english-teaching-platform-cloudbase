# 第10篇：优化用户列表操作列——封装 RowActionsMenu，收纳低频操作

## 一、为什么要优化操作列？

前面已经完成了用户管理的基本功能：

- 新增用户
- 编辑用户
- 启用用户
- 禁用用户
- 重置密码
- 复制邮箱

目前这些操作都横向排列在用户列表的操作列中。

功能少的时候，这样做很直观。但随着业务不断增加，操作列会越来越宽，挤占其他数据列的显示空间。

后台管理系统的数据列本来就比较多。如果每增加一个功能，就在操作列增加一个按钮，最终会影响整个表格的可读性。

而且这不只是用户管理一个模块的问题。后面的客户、代理、学员、教师、课程等模块，操作列都会遇到同样的情况。

所以本篇不只是“把按钮换成菜单”，而是：

1. 定下一套“哪些操作直接展示，哪些操作收进菜单”的规则。
2. 封装一个通用的 `RowActionsMenu` 组件，后续所有模块直接复用。
3. 把菜单里打开弹窗的做法，用正确的方式固定下来，包括键盘用户的焦点返回。
4. 用它改造用户列表的操作列。

最终效果是：无论后续增加多少个操作，表格中每行始终只有两个可见按钮：一个最常用的操作，加一个“更多”菜单。

本篇的目录变化如下：

```text
src/
├── components/
│   └── common/
│       ├── RowActionsMenu.tsx          ← 新增
│       └── ConfirmDialog.tsx           ← 修改
└── modules/
    └── users/
        └── components/
            ├── ResetPasswordDialog.tsx ← 修改
            └── UserRowActions.tsx      ← 修改
```

### 1.1 哪些操作直接展示，哪些进入菜单？

先定规则，再写代码。规则定下来，下一个模块的作者就不需要重新判断。

| 规则 | 说明 |
| --- | --- |
| 每行最多直接展示一个最常用的操作 | 通常是“编辑”或“查看” |
| 有破坏性的操作一律进入菜单 | 比如禁用、删除，并且执行前必须有确认弹窗 |
| 受状态限制的操作进入菜单 | 根据数据状态动态显示或禁用 |
| 菜单里保持固定的顺序 | 先状态类，再账号类，分隔线之后是工具类 |
| 暂时不能用的操作显示为禁用，并写明原因 | 不要直接隐藏，让用户知道这个功能存在 |

用户管理按照这个规则划分：

| 操作 | 类型 | 展示方式 |
| --- | --- | --- |
| 编辑 | 高频 | 直接展示 |
| 禁用用户 | 状态类、破坏性 | 菜单，危险样式 |
| 启用用户 | 状态类 | 菜单 |
| 重置密码 | 账号类 | 菜单 |
| 复制邮箱 | 工具类 | 菜单，分隔线之后 |

## 二、先认识 Dropdown Menu 组件

### 2.1 项目中已经有下拉菜单组件

打开：

`src/components/ui/dropdown-menu.tsx`

可以看到项目已经封装了以下组件：

- `DropdownMenu`：下拉菜单根组件。
- `DropdownMenuTrigger`：触发菜单的按钮。
- `DropdownMenuContent`：菜单内容区域。
- `DropdownMenuItem`：菜单中的单个选项。
- `DropdownMenuSeparator`：菜单分隔线。

这些组件来自项目已经安装的 `@base-ui/react/menu`，所以本篇不需要安装依赖。

### 2.2 理解下拉菜单的组成

一个最基本的下拉菜单由三个部分组成：

```tsx
<DropdownMenu>
  <DropdownMenuTrigger>
    更多
  </DropdownMenuTrigger>

  <DropdownMenuContent>
    <DropdownMenuItem>
      编辑
    </DropdownMenuItem>

    <DropdownMenuItem>
      删除
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

- `DropdownMenu`：根容器，管理菜单的打开和关闭状态。
- `DropdownMenuTrigger`：用户点击它，打开菜单。
- `DropdownMenuContent`：菜单打开后展示的内容。每一个 `DropdownMenuItem` 就是一个可以选择的操作。

### 2.3 用 render 复用项目的 Button

本项目使用的是 Base UI 版本，触发按钮可以通过 `render` 属性复用现有的 Button 组件：

```tsx
<DropdownMenuTrigger
  render={<Button variant="ghost" size="icon" />}
>
  <Ellipsis />
</DropdownMenuTrigger>
```

这样既能使用菜单的触发行为，也能保留项目统一的按钮样式。

### 2.4 一个容易写错的地方：disabled 要放在 Trigger 上

如果需要禁用触发按钮，很容易这样写：

```tsx
<DropdownMenuTrigger
  render={<Button disabled={changing} />}
>
```

这是错的。

Base UI 的 `Menu.Trigger` 自己持有 `disabled` 属性，它用自己的 `disabled` 来决定按钮是否禁用。写在 `render` 传入的元素上，可能被它覆盖，导致按钮并没有真正被禁用。

正确的写法是把 `disabled` 放在 `DropdownMenuTrigger` 本身：

```tsx
<DropdownMenuTrigger
  disabled={changing}
  render={<Button variant="ghost" size="icon" />}
>
```

### 2.5 菜单项点击后会自动关闭

```tsx
<DropdownMenuItem onClick={() => setStatusAction("disable")}>
  禁用用户
</DropdownMenuItem>
```

普通的菜单项，在点击之后默认会关闭菜单。官方用 `closeOnClick` 属性控制这个行为，默认值就是关闭。

所以我们只需要在 `onClick` 里设置状态，不需要额外编写关闭菜单的逻辑。

## 三、核心模式：从菜单打开弹窗

这是本篇最需要理解的一点，也是以后所有模块最容易出错的地方。

启用、禁用需要确认弹窗，重置密码需要表单弹窗。菜单项点击之后，如何打开它们？

### 3.1 官方推荐的做法

Base UI 官方文档的“从菜单打开对话框”一节，给出的做法是：

1. 对话框的 `open` 状态由外部控制。
2. 在菜单项的 `onClick` 里，把状态设为打开。
3. 对话框使用 `finalFocus` 属性，在关闭时，把焦点还给菜单的触发按钮。

我们的 `UserRowActions` 已经是这样组织的：

```tsx
const [resetOpen, setResetOpen] = useState(false);

// 菜单项
onSelect: () => setResetOpen(true)

// 弹窗
<ResetPasswordDialog open={resetOpen} onOpenChange={setResetOpen} />
```

### 3.2 弹窗必须放在菜单的外面

**不要把弹窗写在 `DropdownMenuContent` 的内部。**

菜单内容在关闭之后会被卸载。如果弹窗是菜单内容的一部分，点击菜单项的那一刻，菜单关闭，弹窗跟着一起被卸载，还没来得及显示就消失了。

正确的结构是：

```text
<>
  <RowActionsMenu />      ← 菜单，只负责提供入口
  <ConfirmDialog />       ← 弹窗，和菜单平级
  <ResetPasswordDialog /> ← 弹窗，和菜单平级
</>
```

**下拉菜单负责选择操作，弹窗负责确认和执行。**

### 3.3 为什么需要焦点返回？

键盘用户用 Tab 键移动到“更多”按钮，回车打开菜单，选择一个选项，弹窗打开。弹窗关闭之后，焦点应该回到“更多”按钮，用户才能继续操作。

如果不处理，弹窗关闭后焦点可能丢失到页面开头，键盘用户需要重新从头 Tab。

所以弹窗需要知道“关闭后，焦点还给谁”。后面第六节会给两个弹窗增加这个能力。

## 四、先检查三件事

后面的代码依赖项目里已有组件的三个特性。动手之前先检查，避免写完才发现类型报错。

**1. DropdownMenuItem 是否支持 `variant="destructive"`。**

打开 `src/components/ui/dropdown-menu.tsx`，找到 `DropdownMenuItem`，看它是否有 `variant` 属性，并且包含 `destructive`。

如果没有，把第五节 `RowActionsMenu` 里的 `variant={...}` 那一行，换成：

```tsx
className={action.destructive ? "text-destructive" : undefined}
```

**2. DropdownMenuTrigger 能否接收 `ref`。**

焦点返回需要拿到触发按钮的引用。项目使用 React 19 时，`ref` 是普通属性，会随着 `...props` 传下去。如果你的 React 版本较低，需要确认封装的 `DropdownMenuTrigger` 使用了 `forwardRef`。

**3. 弹窗的 Content 能否接收 `finalFocus`。**

检查 `src/components/ui/alert-dialog.tsx` 和 `src/components/ui/dialog.tsx` 里的 `AlertDialogContent`、`DialogContent`，是否把额外的属性透传给了 Base UI 的 `Popup`。

如果第六节写完之后，TypeScript 提示 `finalFocus` 不存在，就是这里没有透传。需要让这两个 Content 组件接受并转发 Popup 的属性。

## 五、封装 RowActionsMenu

### 5.1 为什么封装？

后面每个业务模块的操作列，都会用到同样的结构：一个可见按钮，加一个“更多”菜单。如果每个模块都重写一遍 `DropdownMenu` 的样板代码，触发按钮、分隔线、危险样式、图标，都要重复。

所以和前面的 `DataTable`、`FormInput` 一样，封装成通用组件。

新建：

`src/components/common/RowActionsMenu.tsx`

完整代码：

```tsx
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
```

### 5.2 理解这个组件

**1. 用数据描述菜单，而不是用 JSX。**

使用者只需要提供一个 `actions` 数组，每一项是一个对象，描述这个操作叫什么、用什么图标、点击后做什么、什么时候隐藏或禁用。

触发按钮、菜单项的结构、分隔线、危险样式，都由组件统一处理，各个模块不再重复。

**2. hidden 和 disabled 的区别。**

- `hidden`：这个操作和当前数据无关，不应该出现。例如已经禁用的用户，不显示“禁用用户”。
- `disabled`：这个操作存在，但现在不能用。例如待开通的用户，显示“重置密码（等待账号绑定）”，并且灰色不可点。

后者比直接隐藏更好：用户知道这个功能存在，也知道为什么暂时不能用。

**3. separatorBefore 防止分隔线出现在最前面。**

```tsx
{action.separatorBefore && index > 0 && <DropdownMenuSeparator />}
```

如果前面的操作都被隐藏了，这一项恰好排在第一个，就不应该再显示分隔线。

**4. 没有可用操作时不渲染。**

全部操作都被隐藏时，返回 `null`，操作列里不会出现一个点开是空白的按钮。

**5. triggerRef。**

让使用者拿到触发按钮的引用，传给弹窗做焦点返回。这是第三节说的核心需求。

**6. aria-label。**

触发按钮只有三个点的图标，没有文字。必须提供 `aria-label`，屏幕阅读器才知道这个按钮是做什么的。

## 六、给弹窗增加焦点返回

### 6.1 修改 ConfirmDialog

打开：

`src/components/common/ConfirmDialog.tsx`

首先在文件顶部增加类型导入：

```tsx
import type { RefObject } from "react";
```

在 `ConfirmDialogProps` 里增加一个属性：

```tsx
  // 弹窗关闭后，焦点返回到这个元素
  finalFocus?: RefObject<HTMLElement | null>;
```

在函数参数的解构里增加 `finalFocus`，然后传给 `AlertDialogContent`：

```tsx
      <AlertDialogContent finalFocus={finalFocus}>
```

其他部分保持不变。

### 6.2 修改 ResetPasswordDialog

打开：

`src/modules/users/components/ResetPasswordDialog.tsx`

同样增加类型导入：

```tsx
import type { RefObject } from "react";
```

在 `ResetPasswordDialogProps` 里增加：

```tsx
  // 弹窗关闭后，焦点返回到这个元素
  finalFocus?: RefObject<HTMLElement | null>;
```

在 `ResetPasswordDialog` 的参数解构里增加 `finalFocus`，然后传给 `DialogContent`：

```tsx
      <DialogContent finalFocus={finalFocus}>
```

两个弹窗的其他逻辑都不用动。这个属性是可选的，原来不传的地方，行为完全不变。

## 七、改造 UserRowActions

本篇主要改造一个文件：

`src/modules/users/components/UserRowActions.tsx`

这个组件已经负责处理用户行内的所有操作，所以不需要修改 `UserListPage.tsx`，也不需要修改 `DataTable.tsx`。

完整代码如下：

```tsx
import { useRef, useState } from "react";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import {
  Ban,
  CheckCircle2,
  Copy,
  KeyRound,
  Pencil,
} from "lucide-react";

import ConfirmDialog from "@/components/common/ConfirmDialog";

import RowActionsMenu from "@/components/common/RowActionsMenu";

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

  // 菜单触发按钮的引用，弹窗关闭后把焦点还给它
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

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
        {/* 高频操作：编辑，始终显示 */}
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

        {/* 其余操作：统一收纳到更多菜单 */}
        <RowActionsMenu
          triggerRef={menuTriggerRef}
          disabled={changing}
          actions={[
            // 状态类
            {
              key: "disable",
              label: "禁用用户",
              icon: Ban,
              destructive: true,
              hidden:
                user.status !== BUSINESS_USER_STATUS.ACTIVE,
              onSelect: () => setStatusAction("disable"),
            },
            {
              key: "enable",
              label: "启用用户",
              icon: CheckCircle2,
              hidden:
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
    </>
  );
}
```

## 八、理解这次改造

### 8.1 组件里还剩下什么？

对比上一篇，`UserRowActions` 里不再有 `DropdownMenu`、`DropdownMenuItem` 这些菜单的样板代码。它只做三件事：

1. 声明有哪些操作，以及每个操作的显示条件。
2. 管理这一行的状态：待确认的操作、是否正在执行、弹窗是否打开。
3. 把弹窗和菜单平级放置，并把焦点引用传给弹窗。

### 8.2 菜单项为什么根据状态显示？

```tsx
{
  key: "disable",
  hidden: user.status !== BUSINESS_USER_STATUS.ACTIVE,
  ...
}
```

只有正常用户才显示“禁用用户”，只有已禁用的用户才显示“启用用户”。

重置密码则是另一种情况：待开通用户还没有绑定 CloudBase Auth 认证账号，没有可以重置的密码。我们不隐藏它，而是显示为禁用状态，并在名称里写明原因“等待账号绑定”。

需要注意：前端隐藏或禁用菜单项，只是改善用户体验，真正的权限检查仍然在云函数中完成。不能因为前端不显示某个菜单，就认为用户无法调用对应接口。

### 8.3 为什么保留原来的确认弹窗？

菜单只负责提供操作入口，并不意味着点击菜单项就应该立即执行危险操作。

比如禁用用户：

1. 点击更多。
2. 点击禁用用户。
3. 弹出确认窗口。
4. 管理员再次确认。
5. 调用 `adminUser` 云函数。
6. 成功后刷新列表。

重置密码也一样，点击菜单项后仍然打开原来的 `ResetPasswordDialog`。

### 8.4 菜单为什么在操作执行期间禁用？

```tsx
<RowActionsMenu disabled={changing} ... />
```

`changing` 为 `true` 时，触发按钮本身被禁用，菜单打不开，避免同一行重复提交。

## 九、运行验证

在项目根目录执行：

```bash
pnpm dev
```

打开用户管理页面，逐项检查。

### 9.1 检查操作列

- 每一行只有编辑和更多两个可见按钮。
- 编辑按钮可以正常进入用户编辑页面。
- 更多按钮可以正常打开下拉菜单。
- 菜单靠右对齐，不会超出页面边界。

### 9.2 检查不同用户状态

| 用户状态 | 预期菜单 |
| --- | --- |
| 待开通 | 重置密码（等待账号绑定，灰色不可点）、分隔线、复制邮箱 |
| 正常 | 禁用用户（危险样式）、重置密码、分隔线、复制邮箱 |
| 已禁用 | 启用用户、重置密码、分隔线、复制邮箱 |

### 9.3 检查原有业务功能

- 禁用用户仍然需要二次确认。
- 启用用户仍然需要二次确认。
- 重置密码仍然打开原来的密码弹窗。
- 密码校验规则仍然有效。
- 复制邮箱能够正常工作。
- 操作成功后仍然有 Toast 提示，启用、禁用后用户列表正常刷新。
- 操作执行期间，更多按钮处于禁用状态。

### 9.4 检查键盘操作和焦点返回

这一项是本篇新增的，必须实际操作一遍。

1. 用 Tab 键移动到某一行的“更多”按钮。
2. 按回车，菜单打开。
3. 用上下方向键移动，按回车选择“重置密码”。
4. 弹窗打开，焦点进入弹窗里的输入框。
5. 按 Esc 关闭弹窗。
6. 焦点应该回到刚才那一行的“更多”按钮。

对“禁用用户”的确认弹窗重复一遍。如果焦点没有回到“更多”按钮，回到第四节检查 `finalFocus` 是否被透传。

### 9.5 检查菜单的定位和裁剪

用户列表的操作列是固定在右侧的，外面还有横向滚动的容器，需要确认菜单不会被它们影响：

- 把每页条数调到 50 以上，滚动到最后一行，打开菜单。菜单应该向上翻转，不能被页面底部截断。
- 缩小浏览器窗口，让表格出现横向滚动条，然后打开菜单。菜单应该完整显示，不能被表格容器的边界裁剪。
- 在窄屏幕下，菜单仍然靠右对齐，没有超出屏幕。

### 9.6 检查代码质量

```bash
pnpm lint

pnpm build
```

两条命令都应该通过。`build` 会做 TypeScript 类型检查，第四节里提到的三个组件特性，如果有不匹配，会在这里报错。

另外可以顺便看一下 `DataTable` 里操作列表头的固定宽度。改造之后，操作列的内容变窄了，如果觉得空白过多，可以把表头的 `w-32` 收窄一些。这不是必须的。

## 十、总结

本篇没有增加任何新的业务接口，也没有修改数据库。

我们调整了用户管理列表的交互方式，并且沉淀了一个可以复用的组件：

- **一套明确的规则：** 每行最多直接展示一个最常用的操作；破坏性操作进入菜单并且带确认；暂时不能用的操作显示为禁用并写明原因。
- **`RowActionsMenu`：** 用数据描述菜单，触发按钮、分隔线、危险样式、图标由组件统一处理，各个模块只需要声明有哪些操作。
- **从菜单打开弹窗的正确模式：** 弹窗和菜单平级放置，状态由外部控制，关闭后通过 `finalFocus` 把焦点还给触发按钮。
- **根据状态动态显示：** `hidden` 表示和当前数据无关，`disabled` 表示暂时不能用。

以后开发客户、代理、学员等模块的操作列，只需要：

1. 声明 `actions` 数组。
2. 管理本行的弹窗状态。
3. 把弹窗和菜单平级放置，并传入 `finalFocus`。

这是后台管理系统里很常见的设计方式，也符合整个系列一直遵循的原则：把重复的结构抽成通用组件，把差异留给属性和数据。

**界面不应该因为功能增加而变得越来越拥挤。功能可以不断增加，但操作入口应该有明确的层次。**
