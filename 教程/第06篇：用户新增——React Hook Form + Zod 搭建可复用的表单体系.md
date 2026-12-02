@[TOC](目录)

# 一、本篇目标

上一节已经完成用户管理列表，包含关键词查询、状态筛选、分页和通用表格组件。

本节继续实现用户新增功能。

但和列表一样，我们真正的目标不只是做出一个新增页面，而是把表单的基础设施搭起来。

后面的客户、代理、学员、教师、课程、课时等模块，都会有新增和编辑表单。如果每个表单都从头写一遍状态管理、错误映射、布局和按钮，维护成本会非常高。

所以本篇完成两件事：

1. 实现用户新增功能。
2. 建立后续所有业务模块都能复用的表单模式。

功能部分完成后，系统具备：

1. 在用户列表上方增加全局操作区域，提供「新增用户」按钮。
2. 点击按钮，进入用户新增页面。
3. 使用表单录入姓名、邮箱和手机号。
4. 点击保存，使用 Zod 校验必填字段和输入规则。
5. 校验不通过时，对应输入框显示红色边框，并在字段下方显示错误原因。
6. 校验通过后，将数据写入 CloudBase PostgreSQL 的 `public.users` 表。
7. 邮箱重复时，把错误直接显示在邮箱字段下方。
8. 保存成功后提示用户，并返回用户列表，重新加载数据。

基础设施部分完成后，系统具备：

1. `FormInput`：绑定 React Hook Form 的通用输入字段，内置标签、必填标记、错误提示。
2. `FormGrid`：可配置列数的表单网格布局。
3. `FormFooter`：统一的保存和取消操作区。
4. `UserForm`：可同时用于新增和下一篇编辑的用户表单。
5. 服务端错误回填字段的处理模式。

本篇的目录结构如下：

```text
cloudbase/
└── migrations/
    └── 20261202100000_allow_admin_insert_users.sql   ← 新增

src/
├── components/
│   └── common/
│       └── form/                                      ← 新增
│           ├── FormInput.tsx
│           ├── FormGrid.tsx
│           └── FormFooter.tsx
│
├── modules/
│   └── users/
│       ├── components/
│       │   └── UserForm.tsx                           ← 新增
│       ├── types.ts
│       ├── schema.ts                                  ← 修改
│       └── service.ts                                 ← 修改
│
├── pages/
│   └── admin/
│       └── users/
│           ├── UserListPage.tsx                       ← 修改
│           └── UserCreatePage.tsx                     ← 新增
│
└── App.tsx                                        ← 修改
```

我们继续遵循上一节的架构约定，并做一点扩展：

- `components/common/form/`：与业务无关的通用表单组件。
- `modules/<领域>/schema.ts`：数据校验规则。
- `modules/<领域>/service.ts`：与数据库交互。
- `modules/<领域>/components/`：这个领域自己的业务组件，例如 `UserForm`。
- `pages`：只负责页面布局和流程跨转，不写具体表单。

# 二、前置知识

## 2.1 表单方案怎么选？

React 本身支持 HTML 原生表单：

```tsx
<form onSubmit={handleSubmit}>
  <input name="name" />
  <button type="submit">保存</button>
</form>
```

但 React 没有提供完整的表单状态管理和校验方案。实际开发中常见的组合有：

| 方案 | 作用 |
| --- | --- |
| React 原生 form + useState | 手动管理每个字段的值、错误和提交 |
| React Hook Form | 统一管理表单状态、校验触发、提交和错误 |
| Zod | 定义数据结构和校验规则 |
| shadcn/ui Field | 标签、描述、错误提示的结构和样式 |

用原生 form 加 useState，三个字段的表单当然可以写出来。

但我们的项目有七个以上的业务模块，每个模块都有新增和编辑。如果每个表单都重复以下这些代码：

- 用 `useState` 保存表单数据。
- 写 `handleChange` 更新字段。
- 把 Zod 的 `safeParse` 结果手动转换成字段错误。
- 用户修改字段时手动清除错误。
- 手动维护保存中状态。

那么后面每一个表单都会多出一大段结构相同的样板代码。

所以本项目采用 shadcn/ui 官方目前推荐的组合：

**React Hook Form + Zod + shadcn/ui Field。**

分工如下：

- React Hook Form：管理表单状态、触发校验、处理提交。
- Zod：定义校验规则，这份规则同时给前端表单和 Service 层使用。
- shadcn/ui Field：负责界面结构。

它们不是互相替代的关系，而是各管一层。

## 2.2 shadcn/ui 的 Field 组件

shadcn/ui 提供了一组专门用于构建表单的组件：

| 组件 | 作用 |
| --- | --- |
| Field | 单个字段的容器 |
| FieldLabel | 字段标签 |
| FieldDescription | 字段说明文字 |
| FieldError | 字段错误提示 |
| FieldGroup | 一组字段的容器，负责字段间距 |
| FieldSet / FieldLegend | 带标题的语义分组 |

一个字段的标准结构是：

```text
Field
├── FieldLabel
├── Input / Select / Switch ...
├── FieldDescription
└── FieldError
```

错误状态的写法是给 `Field` 设置 `data-invalid`，给控件设置 `aria-invalid`。

有了它，我们不再手写 `<div className="space-y-2">`、红色错误文字和 `aria-describedby` 这些样板。

## 2.3 Controller：把输入框接入表单状态

React Hook Form 提供了 `Controller` 组件，用来把一个受控输入控件接入表单。

它的 `render` 函数提供两个对象：

- `field`：控件需要的 `value`、`onChange`、`onBlur`、`name` 等。
- `fieldState`：当前字段的状态，包括 `invalid` 和 `error`。

基本写法：

```tsx
<Controller
  name="name"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor="name">姓名</FieldLabel>
      <Input
        {...field}
        id="name"
        aria-invalid={fieldState.invalid}
      />
      {fieldState.invalid && (
        <FieldError errors={[fieldState.error]} />
      )}
    </Field>
  )}
/>
```

这段写法的每一个字段都要重复一遍。所以本篇会把它封装成一个通用的 `FormInput`，业务代码里只需要写一行。

## 2.4 Zod 的角色

Zod 是一个 TypeScript 优先的数据校验库。

```ts
const userSchema = z.object({
  name: z.string().min(1, "请输入姓名"),
});
```

它同时给我们两件东西：

- 校验规则：前端表单用它即时提示，Service 层用它保证数据写入前的合法性。
- TypeScript 类型：用 `z.infer` 从规则里推导出表单数据类型，不需要再手写一份。

React Hook Form 通过 `@hookform/resolvers/zod` 提供的 `zodResolver`，把 Zod Schema 接入表单校验。

需要注意，前端校验不能替代数据库约束和权限控制。

## 2.5 shadcn/ui 有网格表单布局组件吗？

没有。

shadcn/ui 没有类似低代码平台里“表单容器、配置几列”的组件。列数这类布局，靠 Tailwind 的 `grid` 类完成。

这并不意味着要在每个表单里都手写一遍 `div`。我们只需要按照与上一篇相同的方式，写一个小的 `FormGrid` 组件，把“几列”变成一个属性：

```tsx
<FormGrid columns={2}>
  <FormInput ... />
  <FormInput ... />
</FormGrid>
```

以后所有表单都用它，列数的响应式规则只维护一份。

# 三、安装依赖和组件

安装表单相关的依赖：

```bash
pnpm add react-hook-form @hookform/resolvers
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/c7e543773c11493da61409d351b45cc7.png)

Zod 在上一篇已经安装，这里不需要重复安装。

添加 shadcn/ui 的 Field 组件：

```bash
pnpm dlx shadcn@latest add field
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/80c6a4130dc5485082df27655ea86915.png)

项目已经初始化为 Base UI 版本，添加组件时继续使用当前配置即可。

本篇还会用到之前已经添加的 `input`、`button`、`card` 组件，不需要重复添加。

# 四、准备数据库新增权限

## 4.1 为什么还需要修改数据库权限？

上一节我们通过 `GRANT SELECT` 加 RLS 策略，实现了只有有效管理员才能读取用户列表。

但读取权限和新增权限是两回事。

当前 `authenticated` 角色在 `public.users` 上只有 `SELECT` 权限，没有 `INSERT` 权限。如果前端直接执行新增操作，即使当前用户是管理员，也会因为没有权限而失败。

所以我们需要单独开放管理员新增用户的权限。

## 4.2 创建数据库迁移文件

继续使用迁移管理数据库变更。在项目根目录找到：

```text
cloudbase/migrations/
```

新建文件：

```text
20261202100000_allow_admin_insert_users.sql
```

完整代码：

```sql
-- 1. 只允许 authenticated 角色写入指定字段
-- 不允许前端直接写入 auth_user_id、is_admin、status 等字段
GRANT INSERT (name, email, phone)
ON TABLE public.users
TO authenticated;

-- 2. 只有有效管理员可以新增业务用户
CREATE POLICY users_admin_insert
ON public.users
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_active_admin()
);
```

这里有两个重要设计。

**第一，只开放必要字段的写入权限。**

我们只授权：

- `name`
- `email`
- `phone`

不允许前端直接设置：

- `auth_user_id`：认证账号关联 ID。
- `is_admin`：管理员标记。
- `status`：业务用户状态。

这些字段由数据库默认值和触发器处理。

这样可以避免前端通过新增接口给自己或其他人设置管理员权限。

**第二，通过 RLS 限制新增操作。**

`WITH CHECK` 表示数据库在执行 INSERT 时，需要检查新记录是否符合指定条件。

这里调用上一节已经创建的：

```sql
public.is_active_admin()
```

只有有效管理员才能新增业务用户。

## 4.3 执行迁移

执行前，先确认此前的迁移都已经成功执行。本篇依赖上一篇创建的 `is_active_admin()`：

```bash
tcb db pg migration list -e <环境ID>
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/13ae8120988f4a699fc562a1a7b0e067.png)

然后预览：

```bash
tcb db pg migration up -e <环境ID> --dry-run
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/c6ec253334704ecb96067b613fed3d61.png)

确认执行计划中包含本篇新增的迁移文件，再正式执行：

```bash
tcb db pg migration up -e <环境ID>
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/94079622776d4f01b4d4b8f8a40a6375.png)

执行完成后，数据库就具备了管理员新增业务用户的权限。

# 五、扩展用户表单校验规则

打开：

```text
src/modules/users/schema.ts
```

当前文件已经有用户列表查询的 Zod 校验规则。

我们不新建一个重复的校验文件，而是在原有文件中继续扩展。在文件末尾增加：

```ts
// 用户表单校验（新增和下一篇的编辑共用）
export const userFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请输入姓名")
    .max(100, "姓名不能超过100个字符"),

  email: z
    .string()
    .trim()
    .min(1, "请输入邮箱")
    .max(255, "邮箱不能超过255个字符")
    .pipe(z.email("请输入正确的邮箱地址")),

  phone: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        /^[0-9+()\-\s]{6,30}$/.test(value),
      "请输入正确的手机号"
    ),
});

// 从 Zod Schema 推导表单数据类型
export type UserFormValues = z.infer<typeof userFormSchema>;
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/4461004691e940dcbdf6f42057177a64.png)

这里有几个知识点。

**1. 为什么叫 userFormSchema，而不是 userCreateSchema？**

新增和编辑用户时，姓名、邮箱、手机号的规则是一样的。把它命名为表单规则，下一篇的编辑页面就可以直接复用。

**2. trim()**

去掉字符串前后的空格。用户输入 `   张三 ` 会被处理成 `张三`。

**3. min() 和 max()**

限制字符串长度。姓名至少一个字符，最多 100 个字符；邮箱不能为空，最多 255 个字符。这两个长度和数据库字段的长度保持一致。

**4. email()**

检查输入内容是否符合邮箱格式。

**5. refine() 和手机号正则**

`refine()` 可以编写自定义校验规则。

手机号允许不填。如果填写，要求是 6 至 30 个字符，并且只允许数字、加号、括号、连字符和空白字符。

正则里的“连字符”写成 `\-`，空白字符写成 `\s`。这里只写一个反斜杠。如果写成两个，正则会把“反斜杠”和字母 `s` 当成允许的字符，错误地放行一些输入。

这里没有强制限定为中国大陆 11 位手机号，避免把业务系统绑定到单一地区的格式。

**6. 为什么不在 Schema 里把空手机号转成 null？**

数据库的 `phone` 字段允许为空，表单没填写时得到的是空字符串。把“空字符串变 null”放进 Zod 的 `transform()` 也可以，但它会让 Schema 的输入类型和输出类型不一致，表单里的类型就需要区分两份。

所以我们让 Schema 只负责校验，输入和输出类型保持一致，把“空字符串变 null”放在 Service 写入数据库的位置。

**7. z.infer**

`UserFormValues` 是从 Schema 自动推导出的类型。以后修改校验规则时，类型会随之变化，不需要再手动维护一份重复的类型定义。

# 六、实现用户新增 Service

## 6.1 为什么先写 Service？

Service 是业务数据访问层。

页面和表单组件不应该直接操作数据库。它们只需要知道：

```ts
await createUser(values);
```

至于如何校验、如何写入 PostgreSQL、如何处理数据库错误，都放在 Service 中。

## 6.2 修改 service.ts

打开：

```text
src/modules/users/service.ts
```

首先修改顶部对 `./schema` 的导入，让它同时导入新的规则和类型：

```ts
import {
  userFormSchema,
  userListQuerySchema,
  type UserFormValues,
} from "./schema";
```

然后在 `getUserList` 函数后面增加：

```ts
/**
 * 邮箱已存在错误
 * 页面可以通过这个错误类型，把提示直接显示在邮箱字段下方
 */
export class UserEmailExistsError extends Error {
  constructor() {
    super("该邮箱已经存在，请勿重复添加");

    this.name = "UserEmailExistsError";
  }
}

// 判断是否是唯一约束冲突
function isUniqueViolation(error: {
  message: string;
  code?: unknown;
}) {
  return (
    String(error.code) === "23505" ||
    /duplicate key|unique/i.test(error.message)
  );
}

/**
 * 新增业务用户
 */
export async function createUser(
  rawData: UserFormValues
): Promise<void> {
  // 在 Service 层再次校验数据
  const data = userFormSchema.parse(rawData);

  const db = cloudbase.rdb();

  const { error } = await db
    .from("users")
    .insert({
      name: data.name,
      email: data.email,
      // 空字符串转换为 null
      phone: data.phone || null,
    });

  if (error) {
    if (isUniqueViolation(error)) {
      throw new UserEmailExistsError();
    }

    throw new Error(error.message);
  }
}
```

这里重点理解几个地方。

**第一，Service 层再次校验。**

表单提交前会通过 `zodResolver` 校验一次，但 Service 不能假设所有调用者都经过了表单校验。

所以在真正写入数据库前，再执行：

```ts
const data = userFormSchema.parse(rawData);
```

校验不通过时，Zod 会抛出错误，后续数据库写入不会执行。

**第二，只传递允许写入的字段。**

`insert()` 里只传了 `name`、`email` 和 `phone`。`status`、`is_admin` 和 `auth_user_id` 不由前端提供。

**第三，邮箱重复给出专用的错误类型。**

数据库中已经建立了邮箱规范化唯一索引：

```sql
CREATE UNIQUE INDEX users_email_normalized_uq
ON public.users (LOWER(BTRIM(email)));
```

这意味着 `Test@example.com` 和 `test@example.com` 也会被认为是重复邮箱。

前端可以提前做格式校验，但无法可靠地判断邮箱是否已经存在。因此，最终是否允许写入，必须以数据库唯一约束为准。

PostgreSQL 的 `23505` 是唯一约束冲突对应的错误代码。但 SDK 返回的错误对象里是否带有这个代码，取决于 SDK 的实现，所以我们同时检查了错误信息中是否包含 `duplicate key` 或 `unique`。验证阶段会让你打印一次真实的错误对象，确认它的结构。

继续使用自定义错误类型 `UserEmailExistsError`，是为了让页面能区分“这是一个应该显示在邮箱字段下的错误”和“这是一个普通的系统错误”。

## 6.3 理解数据库触发器

在前面的章节中，我们已经建立了：

```sql
trg_match_auth_user_on_insert
```

这个触发器会在新增业务用户时，尝试根据邮箱匹配 `auth.users` 中的认证账号。

如果找到相同邮箱的认证账号：

- 自动设置 `auth_user_id`。
- 如果当前状态是 `pending`，则自动调整为 `active`。

如果没有找到认证账号：

- `auth_user_id` 保持空值。
- `status` 使用数据库默认值 `pending`。

因此，本篇不需要在前端实现认证账号绑定逻辑。

我们只负责录入业务用户资料，数据库触发器负责账号匹配。

这也说明为什么前端不能随意设置 `auth_user_id` 和 `status`。

# 七、封装通用表单组件

到这里，数据库、校验规则和 Service 都准备好了。接下来是本篇最重要的部分：封装后续所有表单都能复用的基础组件。

我们在 `components/common/` 下新建一个 `form` 目录：

```text
src/components/common/form/
├── FormInput.tsx
├── FormGrid.tsx
└── FormFooter.tsx
```

这三个组件都与具体业务无关，不认识“用户”，也不认识“客户”，只关心表单本身。

## 7.1 FormInput：绑定表单状态的输入字段

新建：

`src/components/common/form/FormInput.tsx`

完整代码：

```tsx
import type { HTMLInputTypeAttribute } from "react";

import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";

import { Input } from "@/components/ui/input";

type FormInputProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  description?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

export default function FormInput<T extends FieldValues>({
  control,
  name,
  label,
  type = "text",
  placeholder,
  description,
  autoComplete,
  required = false,
  disabled = false,
  className,
}: FormInputProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          data-invalid={fieldState.invalid}
          className={className}
        >
          <FieldLabel htmlFor={name}>
            {label}

            {required && (
              <span className="text-destructive">
                *
              </span>
            )}
          </FieldLabel>

          <Input
            {...field}
            id={name}
            type={type}
            value={(field.value as string | undefined) ?? ""}
            placeholder={placeholder}
            autoComplete={autoComplete}
            disabled={disabled}
            aria-invalid={fieldState.invalid}
          />

          {description && (
            <FieldDescription>
              {description}
            </FieldDescription>
          )}

          {fieldState.invalid && (
            <FieldError errors={[fieldState.error]} />
          )}
        </Field>
      )}
    />
  );
}
```

这个组件把 2.3 节那段样板代码封装了起来。

**1. 泛型 `T extends FieldValues`**

和上一篇的 `DataTable<T>` 一样，`FormInput` 也是泛型组件。

`control` 和 `name` 由使用它的表单决定类型。例如在用户表单里，`name` 只能填写 `"name"`、`"email"`、`"phone"`。写错字段名，TypeScript 会直接报错。

**2. 错误状态从哪里来？**

```tsx
<Field data-invalid={fieldState.invalid}>
```

```tsx
<Input aria-invalid={fieldState.invalid} />
```

`fieldState.invalid` 由 React Hook Form 根据 Zod 的校验结果提供。

项目里的 shadcn `Input` 已经支持 `aria-invalid` 样式，传入后输入框会自动显示红色边框。`Field` 的 `data-invalid` 则让标签等其他部分同步进入错误样式。

**3. 为什么显式设置 value？**

```tsx
value={(field.value as string | undefined) ?? ""}
```

受控输入框的值不应该是 `undefined`，否则 React 会在“非受控”和“受控”之间切换并给出警告。这里统一兜底成空字符串。

**4. required 只是一个视觉标记**

`required` 属性只负责在标签后面显示红色星号。真正的必填校验，来自 Zod 的 `min(1, "请输入姓名")`。

这样“是否必填”只在 Schema 里定义一次，星号只是提醒用户。

**5. className 用来控制占位**

`className` 会传给最外层的 `Field`。后面如果某个字段需要占满整行，可以直接写：

```tsx
<FormInput className="md:col-span-2" ... />
```

## 7.2 FormGrid：可配置列数的表单网格

新建：

`src/components/common/form/FormGrid.tsx`

完整代码：

```tsx
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const columnClasses = {
  1: "grid-cols-1",
  2: "grid-cols-1 md:grid-cols-2",
  3: "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
} as const;

type FormGridProps = {
  columns?: keyof typeof columnClasses;
  className?: string;
  children: ReactNode;
};

export default function FormGrid({
  columns = 2,
  className,
  children,
}: FormGridProps) {
  return (
    <div
      className={cn(
        "grid gap-6",
        columnClasses[columns],
        className
      )}
    >
      {children}
    </div>
  );
}
```

这个组件只有一个核心属性：`columns`。

```tsx
<FormGrid columns={1}>  // 每行一个字段
<FormGrid columns={2}>  // 小屏一列，中屏起两列
<FormGrid columns={3}>  // 小屏一列，中屏两列，大屏三列
```

**为什么不直接写 `grid-cols-${columns}`？**

Tailwind 是在构建时扫描源码里的完整类名，来决定生成哪些样式。如果类名是运行时拼接出来的，Tailwind 扫描不到，对应的样式就不会被生成。

所以这里把每种列数对应的完整类名，提前写成一个对象。这是 Tailwind 里的标准做法。

以后如果要给某个字段整行显示，只需要给它加 `md:col-span-2`；如果要增加四列的布局，只需要在 `columnClasses` 里补一项，所有表单都能使用。

## 7.3 FormFooter：统一的操作区

新建：

`src/components/common/form/FormFooter.tsx`

完整代码：

```tsx
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";

type FormFooterProps = {
  submitting?: boolean;
  submitText?: string;
  onCancel?: () => void;
};

export default function FormFooter({
  submitting = false,
  submitText = "保存",
  onCancel,
}: FormFooterProps) {
  return (
    <div className="flex justify-end gap-3 border-t pt-4">
      {onCancel && (
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </Button>
      )}

      <Button type="submit" disabled={submitting}>
        <Save />

        {submitting ? "正在保存..." : submitText}
      </Button>
    </div>
  );
}
```

保存和取消按钮在每个表单里都是一样的：右对齐、保存中禁用、显示“正在保存...”。

把它抽出来之后，所有表单的底部操作区样式和行为都保持一致。

## 八、封装用户表单 UserForm

基础组件准备好后，开始封装用户表单。

注意，我们把它做成一个独立的 `UserForm` 组件，而不是直接写在新增页面里。

原因很简单：下一篇的编辑页面，用的是同一张表单。

新建：

`src/modules/users/components/UserForm.tsx`

![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/709ce031f70a4af8a2362619fd30f976.png)


完整代码：

```tsx
import { zodResolver } from "@hookform/resolvers/zod";

import {
  useForm,
  type UseFormReturn,
} from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormGrid from "@/components/common/form/FormGrid";

import FormInput from "@/components/common/form/FormInput";

import {
  userFormSchema,
  type UserFormValues,
} from "@/modules/users/schema";

type UserFormProps = {
  defaultValues?: Partial<UserFormValues>;
  submitText?: string;
  onSubmit: (
    values: UserFormValues,
    form: UseFormReturn<UserFormValues>
  ) => Promise<void>;
  onCancel?: () => void;
};

export default function UserForm({
  defaultValues,
  submitText,
  onSubmit,
  onCancel,
}: UserFormProps) {
  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      ...defaultValues,
    },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={form.handleSubmit((values) =>
        onSubmit(values, form)
      )}
    >
      <FormGrid columns={2}>
        <FormInput
          control={form.control}
          name="name"
          label="姓名"
          required
          placeholder="请输入姓名"
          autoComplete="off"
        />

        <FormInput
          control={form.control}
          name="email"
          label="邮箱"
          type="email"
          required
          placeholder="请输入邮箱"
          autoComplete="off"
        />

        <FormInput
          control={form.control}
          name="phone"
          label="手机号"
          type="tel"
          placeholder="请输入手机号（选填）"
          autoComplete="off"
        />
      </FormGrid>

      <FormFooter
        submitting={form.formState.isSubmitting}
        submitText={submitText}
        onCancel={onCancel}
      />
    </form>
  );
}
```

对比 2.1 节说的“每个表单都要重复的样板代码”，现在表单的业务部分只剩下：声明有哪些字段、每个字段叫什么、是否必填。

下面解释几个关键点。

**1. useForm 和 zodResolver**

```tsx
const form = useForm<UserFormValues>({
  resolver: zodResolver(userFormSchema),
  defaultValues: { ... },
});
```

`zodResolver` 把我们在 `schema.ts` 里定义的 Zod 规则接入表单。用户点击保存时，React Hook Form 会先用这套规则校验；校验失败，错误会自动出现在对应字段下方，`onSubmit` 不会被调用。

**2. 为什么表单加了 noValidate？**

邮箱输入框使用了 `type="email"`。如果不加 `noValidate`，浏览器会先用自带的校验弹出一个气泡提示，拦截提交，我们的 Zod 校验就没有机会执行，错误提示的样式也会不统一。

加上 `noValidate` 后，校验统一交给 Zod。

**3. 提交状态不需要自己维护**

```tsx
submitting={form.formState.isSubmitting}
```

`handleSubmit` 会等待我们传入的异步函数执行完成。在这段时间里，`isSubmitting` 自动为 `true`，完成后自动恢复。

不再需要像手写表单那样，自己维护一个 `saving` 状态。

**4. defaultValues 为编辑页面预留**

```tsx
defaultValues: {
  name: "",
  email: "",
  phone: "",
  ...defaultValues,
}
```

新增页面不传 `defaultValues`，表单使用空值；编辑页面传入已有的用户资料，表单就会显示它们。这就是同一张表单能同时服务新增和编辑的原因。

**5. onSubmit 为什么会收到 form？**

```tsx
onSubmit: (
  values: UserFormValues,
  form: UseFormReturn<UserFormValues>
) => Promise<void>;
```

有些错误只有保存到数据库时才知道，比如邮箱已经存在。页面拿到 `form` 后，可以调用 `form.setError("email", ...)`，把服务端返回的错误显示在邮箱字段下面，而不只是弹一个提示。

# 九、创建用户新增页面

有了 `UserForm`，新增页面就变得非常薄：它只负责页面标题、卡片容器，以及提交成功后的跳转。

新建：

`src/pages/admin/users/UserCreatePage.tsx`

完整代码：

```tsx
import type { UseFormReturn } from "react-hook-form";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import UserForm from "@/modules/users/components/UserForm";

import type { UserFormValues } from "@/modules/users/schema";

import {
  createUser,
  UserEmailExistsError,
} from "@/modules/users/service";

export default function UserCreatePage() {
  const navigate = useNavigate();

  async function handleSubmit(
    values: UserFormValues,
    form: UseFormReturn<UserFormValues>
  ) {
    try {
      await createUser(values);

      toast.success("用户新增成功");

      // 返回用户列表
      // 页面重新挂载后会自动重新查询数据
      navigate("/admin/users", {
        replace: true,
      });
    } catch (error) {
      // 邮箱重复：把错误直接显示在邮箱字段下方
      if (error instanceof UserEmailExistsError) {
        form.setError("email", {
          message: error.message,
        });

        return;
      }

      toast.error(
        error instanceof Error
          ? error.message
          : "用户新增失败"
      );
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回用户列表"
          onClick={() => navigate("/admin/users")}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            新增用户
          </h2>

          <p className="text-sm text-muted-foreground">
            创建平台业务用户资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>

          <CardDescription>
            请填写用户的基本资料，姓名和邮箱为必填项
          </CardDescription>
        </CardHeader>

        <CardContent>
          <UserForm
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin/users")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
```

**1. 页面和表单分别负责什么？**

| 部分 | 负责内容 |
| --- | --- |
| UserCreatePage | 页面标题、卡片容器、提交成功后的跳转和提示 |
| UserForm | 字段、布局、校验、提交状态 |
| createUser | 数据库写入 |

页面不知道表单里有几个字段，表单也不知道提交之后要跳转到哪里。以后修改字段，只需要改 `UserForm`；修改跳转流程，只需要改页面。

**2. 为什么用 max-w-3xl 限制宽度？**

后台内容区很宽。只有三个字段的表单如果铺满整个宽度，两列输入框会被拉得很长，视觉上很松散。

给页面容器限制一个最大宽度，表单会显得更紧凑。

**3. 服务端错误怎么回填字段？**

```tsx
if (error instanceof UserEmailExistsError) {
  form.setError("email", {
    message: error.message,
  });

  return;
}
```

邮箱是否重复，前端无法提前知道，只有写入数据库时才会发现。

这时 `createUser` 抛出 `UserEmailExistsError`，页面捕获后用 `setError` 把消息放到邮箱字段上。用户看到的效果，和 Zod 校验失败时完全一样：邮箱输入框变红，下方显示“该邮箱已经存在，请勿重复添加”。

这是一个所有表单都可以沿用的模式：**客户端能判断的错误交给 Zod，只有服务端才知道的错误，用 `setError` 回填到字段。**

# 十、接入路由并增加新增按钮

## 10.1 接入路由

打开：

```text
src/App.tsx
```

首先增加页面导入：

```tsx
import UserCreatePage from "@/pages/admin/users/UserCreatePage";
```

然后在 `/admin` 的子路由中增加：

```tsx
<Route
  path="users/new"
  element={<UserCreatePage />}
/>
```

原来的用户列表路由保持不变：

```tsx
<Route
  path="users"
  element={<UserListPage />}
/>
```

这一部分的路由结构为：

```tsx
<Route path="/admin" element={<AdminLayout />}>
  <Route index element={<DashboardPage />} />

  <Route
    path="users"
    element={<UserListPage />}
  />

  <Route
    path="users/new"
    element={<UserCreatePage />}
  />

  {/* 其他业务路由 */}
</Route>
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/bffa0f4e33b846f296808f2646242caa.png)

因此：

- `/admin/users` 访问用户列表。
- `/admin/users/new` 访问用户新增页面。

这两个页面都处于 `AdminLayout` 内部，会继续使用原有的后台侧边栏和顶部导航。

## 10.2 在用户列表增加新增按钮

打开：

```text
src/pages/admin/users/UserListPage.tsx
```

首先增加两个导入：

```tsx
import { useNavigate } from "react-router";

import { Plus } from "lucide-react";
```

在 `UserListPage` 函数内部第一行增加：

```tsx
export default function UserListPage() {
  const navigate = useNavigate();

  const [keyword, setKeyword] = useState("");
```

注意必须写在组件函数内部。如果写在组件外面，React 会抛出 `Invalid hook call`，整个页面无法渲染。

找到查询条件区域的结尾，在它后面、表格前面增加：

```tsx
{/* 全局操作区域 */}
<div className="flex justify-end">
  <Button onClick={() => navigate("/admin/users/new")}>
    <Plus />
    新增用户
  </Button>
</div>
```

这样用户列表的页面结构就变成：

```text
用户管理标题
    ↓
查询条件区域
    ↓
全局操作区域
    ↓
用户数据表格
    ↓
分页区域
```

新增按钮放在查询条件下方、表格上方，靠右对齐，作为整个用户管理页面的全局操作。

# 十一、保存成功后刷新列表

新增页面保存成功后执行：

```tsx
toast.success("用户新增成功");

navigate("/admin/users", {
  replace: true,
});
```

这里做了两件事：

第一，使用 Sonner 显示成功提示。

第二，导航回用户列表。

用户列表原本通过 `useEffect` 加载数据，依赖查询条件、页码和每页条数。

从用户列表进入新增页面后，列表页面会被卸载。保存成功返回 `/admin/users` 时，列表页面重新挂载，`useEffect` 会重新执行，因此会重新查询数据库。

所以本篇不需要额外增加全局刷新事件，也不需要把列表数据放到全局状态中。对于当前这个简单流程，利用路由切换和页面重新挂载就可以完成刷新。

# 十二、验证功能

先确认迁移已经执行：

```bash
tcb db pg migration list -e <环境ID>
```

启动项目：

```bash
pnpm dev
```

使用管理员账号登录，访问：

```text
/admin/users
```

## 12.1 验证新增入口

点击右上角的「新增用户」。

预期结果：

- 进入用户新增页面。
- 页面仍然显示后台侧边栏。
- 表单显示姓名、邮箱、手机号三个字段。
- 姓名和邮箱标签后面有红色星号。
- 在中等及以上宽度的屏幕上，字段分两列显示；缩小浏览器宽度，字段变成一列。

## 12.2 验证必填校验

不填写任何内容，直接点击保存。

预期结果：

- 姓名输入框显示红色边框，下方显示「请输入姓名」。
- 邮箱输入框显示红色边框，下方显示「请输入邮箱」。
- 不会向数据库提交数据。
- 浏览器没有弹出自带的校验气泡。

然后在姓名框输入内容，预期姓名的错误提示会在重新校验后消失。

## 12.3 验证邮箱格式

姓名填写 `张三`，邮箱填写 `abc@`，点击保存。

预期结果：邮箱输入框显示红色边框，并提示「请输入正确的邮箱地址」。

## 12.4 验证手机号

- 手机号留空：不应该报错。
- 填写 `13800138000`：通过。
- 填写 `138-0013-8000`：通过。
- 填写 `abc123`：提示「请输入正确的手机号」。
- 填写 `12345`（少于 6 位）：提示「请输入正确的手机号」。

## 12.5 验证正常新增

填写：

| 字段 | 示例 |
| --- | --- |
| 姓名 | 张三 |
| 邮箱 | zhangsan@example.com |
| 手机号 | 留空 |

点击保存。

预期结果：

1. 按钮进入「正在保存...」并禁用。
2. 数据成功写入 `public.users`。
3. 页面显示「用户新增成功」。
4. 自动返回用户列表，新增记录出现在列表中。

再到 SQL 编辑器检查：

```sql
SELECT name, email, phone, status, auth_user_id, is_admin
FROM public.users
WHERE email = 'zhangsan@example.com';
```

预期：`phone` 为 `NULL`（而不是空字符串），`is_admin` 为 `false`。

## 12.6 验证邮箱重复

再次新增一个邮箱为 `zhangsan@example.com` 的用户，或者使用大小写不同的 `ZhangSan@Example.com`。

预期结果：

- 邮箱输入框变红，下方显示「该邮箱已经存在，请勿重复添加」。
- 页面停留在新增表单，不会提示成功。

如果这一步只出现了一个普通的错误提示，没有显示在邮箱字段下，说明 `isUniqueViolation` 没有识别出 SDK 返回的错误。

这时，可以在 `service.ts` 的 `createUser` 中，临时在 `if (error)` 里增加一行 `console.log(error)`，查看真实的错误对象结构（是否有 `code`，`message` 里的文字是什么），再调整判断条件。确认后记得删除这行日志。

## 12.7 验证触发器仍然生效

先让一个测试邮箱完成注册并通过验证，再用管理员账号新增同一个邮箱的用户。

预期结果：

- `auth_user_id` 被自动写入。
- `status` 自动变为 `active`。

这一步验证的是：虽然前端没有写入 `auth_user_id` 和 `status` 的权限，但数据库触发器仍然可以设置它们。

## 12.8 验证数据库权限

前面的步骤验证的是功能，这一步验证的是安全边界。前端页面是否隐藏按钮，并不能代替数据库权限控制，最终必须以数据库的执行结果为准。

**场景一：非管理员不能新增用户。**

使用一个 `is_admin = false` 的有效用户登录，直接在地址栏访问 `/admin/users/new`，填写表单并保存。

预期结果：页面提示错误，`public.users` 中没有新增记录。

注意：侧边栏会对普通用户隐藏用户管理菜单，但路由本身目前还没有限制。这正是为什么权限必须在数据库层兜底。后续 RBAC 完成后，我们会再补上页面级的访问控制。

**场景二：前端不能写入受保护的字段。**

临时修改 `createUser` 中的 `insert`，额外加上 `is_admin: true`：

```ts
.insert({
  name: data.name,
  email: data.email,
  phone: data.phone || null,
  is_admin: true, // 仅用于测试，测完删除
})
```

用管理员账号保存。

预期结果：数据库因为没有 `is_admin` 列的写入权限而拒绝，保存失败，数据库中没有新增记录。

测试完成后，务必删除这行代码。

# 本篇总结

本篇完成了用户新增功能，更重要的是，建立了后续所有业务模块的表单模式。

本篇新增和修改的文件：

```text
cloudbase/migrations/
└── 20261201180000_allow_admin_insert_users.sql

src/
├── components/common/form/
│   ├── FormInput.tsx
│   ├── FormGrid.tsx
│   └── FormFooter.tsx
│
├── modules/users/
│   ├── components/UserForm.tsx
│   ├── schema.ts          # 增加 userFormSchema
│   └── service.ts         # 增加 createUser
│
├── pages/admin/users/
│   ├── UserCreatePage.tsx
│   └── UserListPage.tsx   # 增加新增按钮
│
└── App.tsx                # 增加新增路由
```

本篇建立的可复用资产：

| 资产 | 作用 | 后续如何复用 |
| --- | --- | --- |
| FormInput | 绑定表单状态的输入字段，内置标签、必填标记、错误提示 | 所有文本类字段 |
| FormGrid | 可配置列数的响应式表单网格 | 所有表单的布局 |
| FormFooter | 统一的保存和取消操作区 | 所有表单的底部 |
| 校验规则放在 schema.ts | 同一份规则同时给表单和 Service 使用 | 每个模块一份 |
| 服务端错误回填字段 | 用 `setError` 把数据库返回的错误显示在字段下 | 所有有唯一约束的表单 |

以后开发客户、代理、学员等模块的新增页面，标准流程就是：

1. 在 `modules/<领域>/schema.ts` 中定义表单校验规则。
2. 在 `service.ts` 中编写写入方法，并在迁移中授予最小的列权限和 RLS 策略。
3. 用 `FormGrid` 和 `FormInput` 组合出 `XxxForm`。
4. 页面只负责标题、容器和提交成功后的跳转。

目前 `FormInput` 只覆盖文本类输入框。后面遇到下拉选择、开关、多行文本时，按照同样的模式，各封装一个 `FormSelect`、`FormSwitch`、`FormTextarea` 即可，用法和 `FormInput` 保持一致。

通过这一节，我们还掌握了几个重要知识点：

1. 用 React Hook Form 管理表单状态，用 `Controller` 接入受控组件。
2. 用 Zod 定义校验规则，通过 `zodResolver` 接入表单，并用 `z.infer` 推导类型。
3. 用 shadcn/ui 的 Field 组件构建结构统一的表单字段。
4. 用 Tailwind 的 grid 类和一个小的 `FormGrid` 组件，实现可配置列数的表单布局。
5. 通过 Service 统一处理数据库写入，并用自定义错误类型区分业务错误。
6. 通过列级权限和 RLS，限制只有管理员能新增用户，并且只能写入规定的字段。

下一篇我们实现用户编辑。编辑页面会直接复用 `UserForm`：先根据用户 ID 查询现有资料，数据加载完成后再渲染表单，并通过 `defaultValues` 回显。同时还需要明确哪些字段允许修改：邮箱会影响认证账号的匹配，所以需要单独考虑，并在迁移中只授予必要列的 `UPDATE` 权限，避免普通资料编辑影响认证账号关联和管理员权限。
