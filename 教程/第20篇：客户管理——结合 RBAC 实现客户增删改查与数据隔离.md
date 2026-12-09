@[TOC](目录)

# 一、本篇目标：让代理管理自己的客户，超级管理员管理全部客户

前面我们已经完成了 RBAC 权限体系。

现在有了：

- 用户管理：管理平台业务用户。
- 角色管理：给用户分配角色。
- 功能权限：控制用户可以访问哪些页面、执行哪些操作。
- 数据权限：控制用户可以查看和修改哪些数据。

但是，到目前为止，我们还没有真正的业务模块来验证这套权限体系。

本篇开始开发第一个实际业务模块：**客户管理**。

## 1.1 先理解我们的业务场景

我们的英语教学业务主要通过代理拓展客户。

代理负责寻找潜在客户、跟进线索、促成成交。客户缴费成为学员后，代理仍然需要关注学习效果，并在后续促成续费。

整个业务关系可以理解为：

```text
代理 A                  代理 B
  │                       │
  ▼                       ▼
客户 A1                  客户 B1
客户 A2                  客户 B2
客户 A3                  客户 B3
  │                       │
  ▼                       ▼
成交、缴费               成交、缴费
  │                       │
  ▼                       ▼
后续学习跟进             后续学习跟进
  │                       │
  ▼                       ▼
续费                     续费
```

这里有一个重要的业务规则：

**代理之间没有上下级关系，每个代理都是独立的业务参与者。**

代理 A 不需要管理代理 B，也不需要查看代理 B 的客户。

因此，我们不设计代理上下级关系，不设计团队代理，不设计代理层级。

客户归属规则非常简单：

- 代理 A 创建的客户，归属于代理 A。
- 代理 B 创建的客户，归属于代理 B。
- 代理 A 只能查看和修改自己的客户。
- 代理 B 只能查看和修改自己的客户。
- 超级管理员可以查看和修改全部客户。

本篇先完成客户资料管理。客户跟进记录、成交转化、缴费、续费以及学员建档，后续再逐步实现。

## 1.2 本篇完成后的页面效果

客户管理页面包含：

- 客户列表
- 关键词搜索
- 新增客户
- 编辑客户
- 删除客户
- 分页

客户列表根据当前用户的数据权限自动过滤。

代理登录后，只能看到自己的客户。

超级管理员登录后，可以看到所有代理的客户。

## 1.3 本篇需要修改的文件

```text
cloudbase/
└── migrations/
    └── 20261209000001_create_customers.sql

src/
├── modules/
│   ├── customers/
│   │   ├── components/
│   │   │   ├── CustomerForm.tsx
│   │   │   └── CustomerRowActions.tsx
│   │   ├── schema.ts
│   │   ├── types.ts
│   │   └── service.ts
│   │
│   └── permissions/
│       └── constants.ts
│
├── pages/
│   └── admin/
│       └── customers/
│           ├── CustomerListPage.tsx
│           ├── CustomerCreatePage.tsx
│           └── CustomerEditPage.tsx
│
├── config/
│   └── menu.ts
│
└── router/
    └── routes.tsx
```

另外，还需要更新数据库权限、角色默认授权和数据范围函数。

注意：当前仓库采用五个数据库基线文件。它们已经整理为新环境初始化使用的终态文件，本篇不修改历史基线，而是新建一份增量迁移。

---

# 二、先设计客户表：客户归属比客户字段更重要

在写代码之前，先把客户的数据模型确定下来。

## 2.1 客户表需要保存什么？

第一版只保存客户基本资料。

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | 客户主键 |
| name | VARCHAR(100) | 客户姓名 |
| phone | VARCHAR(30) | 联系电话 |
| wechat | VARCHAR(100) | 微信号，选填 |
| source | VARCHAR(100) | 客户来源，选填 |
| owner_user_id | UUID | 客户归属代理 |
| created_by | UUID | 实际创建人 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 更新时间 |

这里有两个字段需要特别说明。

**owner_user_id：客户归属人。**

它决定客户属于谁，是本篇实现数据隔离的关键字段。

**created_by：实际创建人。**

它记录是谁执行了新增操作。

为什么要区分这两个字段？

因为创建人和归属人是两个不同的业务概念。

例如，未来教务人员帮助代理录入客户：

```text
实际创建人：教务 A

客户归属人：代理 B
```

这时：

```text
created_by = 教务 A

owner_user_id = 代理 B
```

不能简单地认为谁创建了客户，客户就一定属于谁。

本篇暂时不实现教务代录功能，新增客户时由数据库自动将当前用户设置为归属人。

但我们提前把两个字段区分开，为后续业务扩展留出空间。

## 2.2 为什么不设计代理上下级关系？

因为我们的业务不需要代理之间形成组织层级。

代理 A 和代理 B 是两个独立的业务参与者。

因此，客户表不需要：

```text
parent_agent_id
agent_level
team_id
```

也不需要为了代理之间的数据隔离，再增加一套代理组织权限。

我们只需要一个：

```text
owner_user_id
```

就能表达客户归属关系。

## 2.3 暂时不增加跟进记录

客户后续会有很多业务动作：

- 电话联系
- 微信沟通
- 课程介绍
- 成交转化
- 缴费
- 学习效果跟进
- 续费

这些内容不应该全部塞进客户表。

后续可以独立设计客户跟进记录表，通过 customer_id 关联客户。

本篇不实现这些功能，避免客户基本资料和业务过程混在一起。

---

# 三、创建客户表并接入数据库 RLS

## 3.1 创建数据库迁移

在项目根目录打开终端：

```bash
tcb db pg migration new create_customers
```
![在这里插入图片描述](https://i-blog.csdnimg.cn/direct/3fa5f7c9aefd4431b714e1c76f5960c2.png)

按照命令输出的路径，打开新建的 SQL 文件。

文件名按照当前迁移规则使用：

```text
20261209000001_create_customers.sql
```

这里需要注意：

新建迁移的时间版本必须晚于当前已经应用的迁移版本。上面的文件名作为本篇示例，如果实际执行时已有更新的迁移，就使用当前时间生成的版本号。

## 3.2 创建 customers 表

在迁移文件中增加：

```sql
CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name VARCHAR(100) NOT NULL,

  phone VARCHAR(30) NOT NULL,

  wechat VARCHAR(100),

  source VARCHAR(100),

  owner_user_id UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE RESTRICT
    DEFAULT public.current_business_user_id(),

  created_by UUID NOT NULL
    REFERENCES public.users(id)
    ON DELETE RESTRICT
    DEFAULT public.current_business_user_id(),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

这里出现了两个熟悉的数据库函数：

```sql
public.current_business_user_id()
```

它在前面已经实现，作用是获取当前登录用户对应的业务用户 ID。

现在我们把它用在字段默认值上。

当代理新增客户时，数据库自动执行：

```text
owner_user_id = 当前业务用户 ID

created_by = 当前业务用户 ID
```

前端不需要传入这两个字段。

这点非常重要。

如果让前端自由传入 owner_user_id，代理就有可能把客户归属设置成其他代理。

**客户归属由数据库决定，而不是由客户端决定。**

## 3.3 增加索引

客户列表最常见的查询方式是：

- 按归属人查询。
- 按创建时间排序。
- 按姓名、电话搜索。

因此增加索引：

```sql
CREATE INDEX customers_owner_created_idx
ON public.customers (
  owner_user_id,
  created_at DESC
);
```

## 3.4 增加更新时间触发器

项目已经有通用的：

```sql
public.set_updated_at()
```

继续复用：

```sql
CREATE TRIGGER trg_customers_set_updated_at
BEFORE UPDATE ON public.customers
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
```

## 3.5 增加审计日志触发器

项目已经实现通用审计函数：

```sql
public.write_audit_log()
```

继续复用：

```sql
CREATE TRIGGER trg_customers_audit
AFTER INSERT OR UPDATE OR DELETE
ON public.customers
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();
```

这样新增、修改、删除客户时，都会记录操作前后的数据。

我们不需要为客户模块再实现一套审计系统。

---

# 四、先给客户表设置数据库访问权限

数据库表创建出来，并不意味着客户端可以随意访问。

我们的项目已经采用：

```text
GRANT / REVOKE
+
RLS
```

两层机制。

GRANT 控制客户端可以执行哪些 SQL 操作。

RLS 控制客户端具体可以访问哪些记录。

## 4.1 撤销默认访问权限

```sql
ALTER TABLE public.customers
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.customers
FROM anon, authenticated;
```

## 4.2 授予查询权限

```sql
GRANT SELECT
ON TABLE public.customers
TO authenticated;
```

## 4.3 授予新增权限

这里故意不授予 owner_user_id 和 created_by 的 INSERT 权限。

```sql
GRANT INSERT (
  name,
  phone,
  wechat,
  source
)
ON TABLE public.customers
TO authenticated;
```

为什么？

因为这两个字段由数据库默认值生成。

客户端不能通过直接传参改变客户归属。

## 4.4 授予修改权限

```sql
GRANT UPDATE (
  name,
  phone,
  wechat,
  source
)
ON TABLE public.customers
TO authenticated;
```

同样不授予：

```text
owner_user_id
created_by
```

的修改权限。

这意味着即使代理有修改客户的功能权限，也不能把客户转移给其他代理。

## 4.5 授予删除权限

```sql
GRANT DELETE
ON TABLE public.customers
TO authenticated;
```

注意：

这里的 DELETE 只是数据库层面允许执行删除语句。

能不能删除具体客户，还要由后面的 RLS 策略判断。

---

# 五、增加客户功能权限

现在客户表已经有了，但是还没有接入项目现有的功能权限体系。

我们继续使用原来的 RBAC，不另起一套权限机制。

## 5.1 需要哪些权限？

本篇需要四个功能权限：

| 权限编码 | 名称 | 作用 |
|---|---|---|
| customers:list | 查看客户 | 查看客户列表和详情 |
| customers:create | 新增客户 | 创建客户 |
| customers:update | 修改客户 | 修改客户资料 |
| customers:delete | 删除客户 | 删除客户 |

注意，数据范围不在这里配置。

例如：

```text
customers:list
```

只表示用户有查看客户的功能权限。

它不表示用户可以查看全部客户。

究竟能看到哪些客户，后面由数据权限决定。

## 5.2 更新权限类型

打开：

```text
src/modules/permissions/constants.ts
```

在 `PermissionCode` 联合类型中增加：

```ts
  | "customers:list"
  | "customers:create"
  | "customers:update"
  | "customers:delete";
```

现在完整的客户权限编码就可以被 TypeScript 识别了。

例如：

```ts
can("customers:create")
```

如果忘记在 `PermissionCode` 中登记，后续使用时 TypeScript 就无法通过类型检查。

## 5.3 在数据库迁移中登记权限

回到本篇 SQL 迁移文件，增加：

```sql
INSERT INTO public.permissions (
  code,
  name,
  description,
  module,
  sort_order,
  status
)
VALUES
  (
    'customers:list',
    '查看客户',
    '查看客户列表和客户资料',
    'customers',
    10,
    'active'
  ),
  (
    'customers:create',
    '新增客户',
    '创建客户资料',
    'customers',
    20,
    'active'
  ),
  (
    'customers:update',
    '修改客户',
    '修改客户基本资料',
    'customers',
    30,
    'active'
  ),
  (
    'customers:delete',
    '删除客户',
    '删除客户资料',
    'customers',
    40,
    'active'
  )
ON CONFLICT DO NOTHING;
```

这里有一个值得复习的数据库机制。

项目已经存在触发器：

```sql
trg_permissions_grant_super_admin
```

当新增权限记录时，它会自动把新权限分配给超级管理员。

因此，超级管理员不需要我们手动增加这四条角色权限关联。

这也是前面设计 RBAC 时，专门增加这个触发器的原因。

## 5.4 给内置代理角色分配客户功能权限

我们希望系统中的代理默认可以管理自己的客户。

继续增加：

```sql
INSERT INTO public.role_permissions (
  role_id,
  permission_id
)
SELECT
  r.id,
  p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'agent'
  AND p.code IN (
    'customers:list',
    'customers:create',
    'customers:update',
    'customers:delete'
  )
ON CONFLICT DO NOTHING;
```

这里没有为代理增加任何管理其他代理的权限。

代理只需要管理自己的客户。

其他自定义角色是否可以管理客户，后续由管理员通过角色权限页面自行配置。

---

# 六、设置代理的数据范围

现在我们已经完成了功能权限。

接下来是本篇最关键的部分：数据权限。

## 6.1 代理只能查看自己的客户

打开：

```text
src/modules/roles/components/RoleDataScopesContent.tsx
```

这里已经存在客户管理的数据范围配置：

```ts
const dataScopeModules = [
  {
    module: "customers",
    label: "客户管理",
  },
];
```

不需要重新增加模块。

我们只需要在数据库中给内置代理角色设置默认数据范围。

回到迁移文件：

```sql
INSERT INTO public.role_data_scopes (
  role_id,
  module,
  view_scope,
  edit_scope
)
SELECT
  r.id,
  'customers',
  'own',
  'own'
FROM public.roles r
WHERE r.code = 'agent'
ON CONFLICT (role_id, module)
DO UPDATE SET
  view_scope = EXCLUDED.view_scope,
  edit_scope = EXCLUDED.edit_scope,
  updated_at = NOW();
```

这条数据表达：

```text
角色：代理

业务模块：customers

查看范围：own

修改范围：own
```

后续管理员可以进入角色管理，修改自定义角色的数据范围。

## 6.2 超级管理员必须能够访问全部数据

这里还要补上一个重要的数据库逻辑。

当前项目的：

```sql
public.get_my_data_scope()
```

会根据用户的角色配置计算数据范围。

但是超级管理员的权限是系统级的，不应该依赖某条普通数据范围配置。

不要修改基线文件，直接把下面这份完整定义写入本篇新增的迁移 `20261209000001_create_customers.sql`：

```sql
CREATE OR REPLACE FUNCTION public.get_my_data_scope(
  p_module TEXT,
  p_action TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_scope_rank INTEGER;
BEGIN

  IF NOT public.is_active_user() THEN
    RETURN 'none';
  END IF;

  IF p_action NOT IN ('view', 'edit') THEN
    RETURN 'none';
  END IF;

  -- 超级管理员默认拥有全部数据范围，不依赖 role_data_scopes 配置
  IF public.is_super_admin() THEN
    RETURN 'all';
  END IF;

  SELECT COALESCE(
    MAX(
      CASE
        WHEN
          CASE
            WHEN p_action = 'view'
              THEN ds.view_scope
            ELSE ds.edit_scope
          END = 'all'
        THEN 2

        WHEN
          CASE
            WHEN p_action = 'view'
              THEN ds.view_scope
            ELSE ds.edit_scope
          END = 'own'
        THEN 1

        ELSE 0
      END
    ),
    0
  )
  INTO v_scope_rank
  FROM public.user_roles ur
  JOIN public.roles r
    ON r.id = ur.role_id
  LEFT JOIN public.role_data_scopes ds
    ON ds.role_id = r.id
   AND ds.module = p_module
  WHERE ur.user_id =
    public.current_business_user_id()
    AND r.status = 'active';

  RETURN CASE v_scope_rank
    WHEN 2 THEN 'all'
    WHEN 1 THEN 'own'
    ELSE 'none'
  END;

END;
$$;

REVOKE ALL ON FUNCTION
public.get_my_data_scope(TEXT, TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.get_my_data_scope(TEXT, TEXT)
TO authenticated;
```

对应的逻辑顺序应该是：

```text
判断用户是否有效
      │
      ▼
是否超级管理员？
      │
   是 ├── 返回 all
      │
   否 ▼
查询用户所有有效角色
      │
      ▼
计算数据范围并集
```

这样，无论超级管理员是否存在 `role_data_scopes` 配置，都可以访问全部客户。

> 说明：当前仓库的 `20261209140000_fix_data_scope_rules.sql` 已经包含这项修正。如果是在该版本之后开始，直接执行该迁移即可，不需要在本篇迁移里重复定义。

### 6.3 多角色仍然采用授权并集

我们之前已经实现了多角色数据范围并集。

例如：

```text
用户 A

代理角色：
customers:view = own

自定义管理角色：
customers:view = all
```

最终：

```text
customers:view = all
```

只要一个有效角色允许查看全部，就可以查看全部。

因此，不需要在客户 Service 中判断当前用户到底属于哪个角色。

数据库函数已经负责计算最终范围。

---

## 七、为客户表创建 RLS 策略

现在开始把功能权限和数据权限真正结合起来。

这是本篇最重要的数据库部分。

### 7.1 查询客户策略

```sql
CREATE POLICY customers_select_policy
ON public.customers
FOR SELECT
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:list'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'view',
    owner_user_id
  )
);
```

这里有两个条件。

第一：

```sql
public.has_permission('customers:list')
```

判断当前用户是否拥有查看客户的功能权限。

第二：

```sql
public.can_access_module_row(
  'customers',
  'view',
  owner_user_id
)
```

判断当前用户是否可以访问这条客户记录。

两个条件必须同时成立。

例如：

```text
代理 A：

有 customers:list
数据范围 own

客户 A：
owner_user_id = 代理 A

客户 B：
owner_user_id = 代理 B
```

最终：

```text
代理 A 可以看到客户 A。

代理 A 看不到客户 B。
```

超级管理员拥有全部功能权限，并且 `get_my_data_scope()` 返回 `all`，所以可以看到全部客户。

### 7.2 新增客户策略

```sql
CREATE POLICY customers_insert_policy
ON public.customers
FOR INSERT
TO authenticated
WITH CHECK (
  (
    SELECT public.has_permission(
      'customers:create'
    )
  )
  AND owner_user_id =
    public.current_business_user_id()
  AND created_by =
    public.current_business_user_id()
);
```

这里为什么没有调用 `can_access_module_row()`？

因为新增数据还没有历史归属关系。

我们采用一个明确规则：

**谁创建客户，客户默认就归属于谁。**

数据库通过字段默认值生成归属人，再由 WITH CHECK 验证。

代理不能把新客户归属到其他代理。

本篇也不实现管理员代代理录入客户。如果未来需要这个能力，再通过受控的创建流程实现，而不是开放客户端随意指定归属人。

### 7.3 修改客户策略

```sql
CREATE POLICY customers_update_policy
ON public.customers
FOR UPDATE
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:update'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
)
WITH CHECK (
  (
    SELECT public.has_permission(
      'customers:update'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
);
```

这里需要理解：

- USING：判断原来的客户记录是否允许修改。
- WITH CHECK：判断修改后的记录是否满足安全条件。

同时，前面已经没有给客户端授予修改 `owner_user_id` 的列权限。

因此代理不能通过修改客户资料，把客户转移给其他代理。

### 7.4 删除客户策略

```sql
CREATE POLICY customers_delete_policy
ON public.customers
FOR DELETE
TO authenticated
USING (
  (
    SELECT public.has_permission(
      'customers:delete'
    )
  )
  AND public.can_access_module_row(
    'customers',
    'edit',
    owner_user_id
  )
);
```

这里删除使用的是：

```text
edit_scope
```

而不是新增一种 delete_scope。

原因是本篇的业务规则中，删除属于对客户记录的修改性管理操作。

因此：

- 代理只能删除自己的客户。
- 超级管理员可以删除全部客户。
- 没有 customers:delete 功能权限的角色，即使拥有修改权限，也不能删除客户。

注意：本篇使用物理删除。后续客户产生跟进记录、缴费记录或学员关联后，需要重新评估删除策略，避免破坏业务历史。

至此，数据库层已经形成完整的访问控制：

```text
功能权限
   │
   ├── customers:list
   ├── customers:create
   ├── customers:update
   └── customers:delete
          │
          ▼
       RLS 策略
          │
          ▼
      数据范围判断
          │
          ├── own
          └── all
```

迁移文件写完后，先预览再执行：

```bash
tcb db pg migration up -e <环境ID> --dry-run
```

确认将要执行的 SQL 无误后正式执行：

```bash
tcb db pg migration up -e <环境ID>
```

执行完成后查看迁移状态：

```bash
tcb db pg migration list -e <环境ID>
```

---

## 八、创建客户模块的 TypeScript 类型和校验规则

数据库部分已经完成。

现在开始前端代码。

我们继续沿用现有项目的模块结构。

### 8.1 创建 types.ts

新建：

```text
src/modules/customers/types.ts
```

写入：

```ts
export type CustomerListItem = {
  id: string;
  name: string;
  phone: string;
  wechat: string | null;
  source: string | null;
  owner_user_id: string;
  owner: {
    name: string;
  } | null;
  created_at: string;
};

export type CustomerDetail = {
  id: string;
  name: string;
  phone: string;
  wechat: string | null;
  source: string | null;
};

export type CustomerFormValues = {
  name: string;
  phone: string;
  wechat: string;
  source: string;
};

export type CustomerListParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

export type CustomerListResult = {
  items: CustomerListItem[];
  total: number;
};
```

这里的 `owner` 是通过客户表的外键关系查询出来的归属人姓名。

代理没有用户管理权限时，关联用户资料可能受到 users 表自身 RLS 的限制，因此页面展示时需要有合理的兜底文案。

### 8.2 创建 schema.ts

新建：

```text
src/modules/customers/schema.ts
```

写入：

```ts
import { z } from "zod";

import { sanitizeKeyword } from "@/lib/db-utils";

import { uuidSchema } from "@/lib/validation";

// 客户列表查询参数
export const customerListQuerySchema = z.object({
  keyword: z
    .string()
    .default("")
    .transform(sanitizeKeyword),

  status: z.string().default("all"),

  page: z.number().int().min(1).default(1),

  pageSize: z.number().int().min(1).max(100).default(10),
});

// 客户基本资料校验
export const customerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请输入客户姓名")
    .max(100, "客户姓名不能超过100个字符"),

  phone: z
    .string()
    .trim()
    .min(1, "请输入联系电话")
    .regex(
      /^[0-9+()\-\s]{6,30}$/,
      "请输入正确的联系电话"
    ),

  wechat: z
    .string()
    .trim()
    .max(100, "微信号不能超过100个字符"),

  source: z
    .string()
    .trim()
    .max(100, "客户来源不能超过100个字符"),
});

// 编辑时使用相同的资料校验规则
export const customerUpdateSchema = customerFormSchema;

export const customerIdSchema = uuidSchema;

export type CustomerFormValues =
  z.infer<typeof customerFormSchema>;
```

这里继续使用 Zod。

它的作用是确保进入 Service 的数据符合预期。

例如客户姓名不能为空，联系电话必须符合基本格式。

注意，前端校验不能代替数据库权限控制。即使有人绕过表单直接请求数据库，RLS 仍然会执行。

---

## 九、创建客户 Service：统一处理数据库操作

接下来创建：

```text
src/modules/customers/service.ts
```

Service 负责和数据库交互。

页面不直接写 SQL，也不负责计算数据范围。

### 9.1 导入依赖

```ts
import { rdb } from "@/lib/cloudbase";

import {
  assertRemoved,
  assertUpdated,
  buildIlikeOr,
} from "@/lib/db-utils";

import {
  customerFormSchema,
  customerIdSchema,
  customerListQuerySchema,
  customerUpdateSchema,
} from "./schema";

import type {
  CustomerDetail,
  CustomerFormValues,
  CustomerListItem,
  CustomerListParams,
  CustomerListResult,
} from "./types";
```

### 9.2 查询客户列表

```ts
export async function getCustomerList(
  rawParams: CustomerListParams
): Promise<CustomerListResult> {
  const params =
    customerListQuerySchema.parse(rawParams);

  const db = rdb();

  const from =
    (params.page - 1) * params.pageSize;

  const to =
    from + params.pageSize - 1;

  let query = db
    .from("customers")
    .select(
      `
        id,
        name,
        phone,
        wechat,
        source,
        owner_user_id,
        created_at,
        owner:users!customers_owner_user_id_fkey (
          name
        )
      `,
      { count: "exact" }
    );

  const search = buildIlikeOr(
    params.keyword,
    ["name", "phone", "wechat"]
  );

  if (search) {
    query = query.or(search);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  return {
    items: (data ?? []) as unknown as CustomerListItem[],
    total: count ?? 0,
  };
}
```

这里有一个非常重要的地方：

整个 Service 没有出现：

```ts
.eq("owner_user_id", currentUserId)
```

也没有判断：

```ts
if (role === "agent")
```

为什么？

因为我们已经把数据访问控制交给数据库 RLS。

代理查询客户列表时，数据库只返回归属于代理自己的客户。

超级管理员查询时，数据库允许返回全部客户。

Service 只负责查询，不需要知道用户当前是什么角色。

### 9.3 查询客户详情

```ts
export async function getCustomerById(
  id: string
): Promise<CustomerDetail | null> {
  if (!customerIdSchema.safeParse(id).success) {
    return null;
  }

  const db = rdb();

  const { data, error } = await db
    .from("customers")
    .select(
      "id, name, phone, wechat, source"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as CustomerDetail | null;
}
```

这里使用 `maybeSingle()`。

如果客户不存在，或者当前用户没有查看这条客户记录的权限，就返回 null。

页面不需要区分这两种情况，可以统一显示：

```text
客户不存在，或者当前账号没有查看权限。
```

### 9.4 新增客户

```ts
export async function createCustomer(
  rawData: CustomerFormValues
): Promise<void> {
  const data = customerFormSchema.parse(rawData);

  const db = rdb();

  const { error } = await db
    .from("customers")
    .insert({
      name: data.name,
      phone: data.phone,
      wechat: data.wechat || null,
      source: data.source || null,
    });

  if (error) {
    throw new Error(error.message);
  }
}
```

注意这里没有提交：

```ts
owner_user_id
created_by
```

它们由数据库默认值自动生成。

这就是我们希望形成的开发习惯：

业务数据由 Service 提交，关键归属信息由数据库负责保护。

### 9.5 修改客户

```ts
export async function updateCustomer(
  id: string,
  rawData: CustomerFormValues
): Promise<void> {
  const customerId = customerIdSchema.parse(id);

  const data = customerUpdateSchema.parse(rawData);

  const db = rdb();

  const { error } = await db
    .from("customers")
    .update({
      name: data.name,
      phone: data.phone,
      wechat: data.wechat || null,
      source: data.source || null,
    })
    .eq("id", customerId);

  if (error) {
    throw new Error(error.message);
  }

  // RLS 下没有权限的更新可能只影响 0 行
  // 因此需要读回数据，确认修改真正生效
  await assertUpdated(
    () => getCustomerById(customerId),
    (saved) =>
      saved.name === data.name &&
      saved.phone === data.phone &&
      saved.wechat === (data.wechat || null) &&
      saved.source === (data.source || null),
    "客户不存在或无权修改"
  );
}
```

这里复用了项目已经存在的：

```ts
assertUpdated()
```

它解决了一个容易忽略的问题：

数据库 RLS 拒绝某条记录的 UPDATE 时，不一定会返回 SQL 错误，有时只是更新了 0 行。

因此不能只判断 `error`。

还要读取一次数据，确认修改真正成功。

### 9.6 删除客户

```ts
export async function deleteCustomer(
  id: string
): Promise<void> {
  const customerId = customerIdSchema.parse(id);

  const db = rdb();

  // 删除之前先确认客户存在且当前用户可见
  const existing = await getCustomerById(customerId);

  if (!existing) {
    throw new Error("客户不存在或无权操作");
  }

  const { error } = await db
    .from("customers")
    .delete()
    .eq("id", customerId);

  if (error) {
    throw new Error(error.message);
  }

  // 删除后再读回，确认删除真正生效
  await assertRemoved(
    () => getCustomerById(customerId),
    "客户不存在或无权操作"
  );
}
```

删除前先查询，是为了避免一种情况：

当前用户没有权限删除某条记录，数据库实际删除了 0 行，但 Service 仍然把它当成成功。

现在删除前后都进行检查，业务反馈更加准确。

---

## 十、创建客户表单组件

接下来创建：

```text
src/modules/customers/components/CustomerForm.tsx
```

我们继续复用项目已有的：

- React Hook Form
- Zod Resolver
- FormGrid
- FormInput
- FormFooter

代码如下：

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
  customerFormSchema,
  type CustomerFormValues,
} from "@/modules/customers/schema";

type CustomerFormProps = {
  defaultValues?: Partial<CustomerFormValues>;

  submitText?: string;

  onSubmit: (
    values: CustomerFormValues,
    form: UseFormReturn<CustomerFormValues>
  ) => Promise<void>;

  onCancel?: () => void;
};

export default function CustomerForm({
  defaultValues,
  submitText,
  onSubmit,
  onCancel,
}: CustomerFormProps) {
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),

    defaultValues: {
      name: "",
      phone: "",
      wechat: "",
      source: "",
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
          label="客户姓名"
          required
          placeholder="请输入客户姓名"
        />

        <FormInput
          control={form.control}
          name="phone"
          label="联系电话"
          required
          type="tel"
          placeholder="请输入联系电话"
        />

        <FormInput
          control={form.control}
          name="wechat"
          label="微信号"
          placeholder="请输入微信号"
        />

        <FormInput
          control={form.control}
          name="source"
          label="客户来源"
          placeholder="例如：朋友介绍、线上推广"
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

这个表单组件既可以用于新增，也可以用于编辑。

区别只是是否传入 `defaultValues`，以及提交按钮显示什么文字。

---

## 十一、创建客户列表页面

新建：

```text
src/pages/admin/customers/CustomerListPage.tsx
```

页面继续使用项目已有的：

- DataTable
- ListFilterBar
- useListQuery
- usePermissions

### 11.1 完整页面代码

```tsx
import { useNavigate } from "react-router";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import DataTable, {
  type DataTableColumn,
} from "@/components/common/DataTable";

import ListFilterBar from "@/components/common/ListFilterBar";

import { useListQuery } from "@/hooks/useListQuery";

import { usePermissions } from "@/contexts/PermissionContext";

import {
  getCustomerList,
} from "@/modules/customers/service";

import type {
  CustomerListItem,
} from "@/modules/customers/types";

import CustomerRowActions from "@/modules/customers/components/CustomerRowActions";

const columns: DataTableColumn<CustomerListItem>[] = [
  {
    key: "name",
    title: "客户姓名",
    width: "140px",
  },
  {
    key: "phone",
    title: "联系电话",
    width: "150px",
  },
  {
    key: "wechat",
    title: "微信号",
    width: "140px",
  },
  {
    key: "source",
    title: "客户来源",
    width: "160px",
  },
  {
    key: "owner_user_id",
    title: "归属代理",
    width: "140px",
    render: (row) => row.owner?.name ?? "我",
  },
  {
    key: "created_at",
    title: "创建时间",
    width: "180px",
    render: (row) =>
      new Date(row.created_at).toLocaleString(),
  },
];

export default function CustomerListPage() {
  const navigate = useNavigate();

  const { can } = usePermissions();

  const list = useListQuery<CustomerListItem>(
    getCustomerList,
    "客户列表加载失败"
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          客户管理
        </h2>

        <p className="text-sm text-muted-foreground">
          管理客户基本资料和客户归属
        </p>
      </div>

      <ListFilterBar>
        <Input
          placeholder="搜索客户姓名、电话或微信号"
          className="w-full md:w-72"
          value={list.keyword}
          onChange={(event) =>
            list.setKeyword(event.target.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              list.search();
            }
          }}
        />

        <Button onClick={list.search}>
          查询
        </Button>

        <Button
          variant="outline"
          onClick={list.clear}
        >
          重置
        </Button>
      </ListFilterBar>

      <div className="flex justify-end">
        {can("customers:create") && (
          <Button
            onClick={() =>
              navigate("/admin/customers/new")
            }
          >
            <Plus />
            新增客户
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={list.data}
        rowKey={(row) => row.id}
        loading={list.loading}
        total={list.total}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        onPageSizeChange={list.changePageSize}
        actions={(row) => (
          <CustomerRowActions
            customer={row}
            onChanged={list.refresh}
          />
        )}
      />
    </div>
  );
}
```

这里要注意：

`useListQuery` 是项目现有的通用列表 Hook。

它负责关键词、分页、加载状态和刷新。

我们不需要为客户管理重新写一套列表状态管理。

另外，列表中的归属代理姓名来自 users 关联查询。如果关联用户资料受到 users 表 RLS 限制，页面使用“我”作为兜底显示。后续如果需要让超级管理员查看全部归属信息，可以继续沿用其现有用户管理权限，或设计专门的安全查询接口。

---

## 十二、实现新增和编辑页面

### 12.1 新增客户页面

新建：

```text
src/pages/admin/customers/CustomerCreatePage.tsx
```

代码：

```tsx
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

import CustomerForm from "@/modules/customers/components/CustomerForm";

import type {
  CustomerFormValues,
} from "@/modules/customers/schema";

import {
  createCustomer,
} from "@/modules/customers/service";

import type {
  UseFormReturn,
} from "react-hook-form";

export default function CustomerCreatePage() {
  const navigate = useNavigate();

  async function handleSubmit(
    values: CustomerFormValues,
    _form: UseFormReturn<CustomerFormValues>
  ) {
    try {
      await createCustomer(values);

      toast.success("客户新增成功");

      navigate("/admin/customers", {
        replace: true,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "客户新增失败"
      );
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回客户列表"
          onClick={() => navigate("/admin/customers")}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            新增客户
          </h2>

          <p className="text-sm text-muted-foreground">
            创建客户基本资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>客户信息</CardTitle>

          <CardDescription>
            姓名和联系电话为必填项
          </CardDescription>
        </CardHeader>

        <CardContent>
          <CustomerForm
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin/customers")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
```

新增页面没有让用户选择归属代理。

因为当前业务规则是代理自己拓展客户，数据库自动将客户归属设置为当前用户。

### 12.2 编辑客户页面

新建：

```text
src/pages/admin/customers/CustomerEditPage.tsx
```

代码：

```tsx
import { useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router";

import { toast } from "sonner";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

import PageLoading from "@/components/common/PageLoading";

import PageMessage from "@/components/common/PageMessage";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import CustomerForm from "@/modules/customers/components/CustomerForm";

import type {
  CustomerFormValues,
} from "@/modules/customers/schema";

import {
  getCustomerById,
  updateCustomer,
} from "@/modules/customers/service";

import type {
  CustomerDetail,
} from "@/modules/customers/types";

export default function CustomerEditPage() {
  const navigate = useNavigate();

  const { id } = useParams();

  const [customer, setCustomer] =
    useState<CustomerDetail | null>(null);

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    async function loadCustomer(customerId: string) {
      setLoading(true);
      setLoadError(false);

      try {
        const result = await getCustomerById(customerId);

        if (cancelled) return;

        setCustomer(result);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "客户资料加载失败"
        );

        setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCustomer(id);

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSubmit(
    values: CustomerFormValues
  ) {
    if (!id) return;

    try {
      await updateCustomer(id, values);

      toast.success("客户资料更新成功");

      navigate("/admin/customers", {
        replace: true,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "客户资料更新失败"
      );
    }
  }

  function backToList() {
    navigate("/admin/customers");
  }

  if (!id) {
    return (
      <PageMessage
        message="客户不存在。"
        onBack={backToList}
      />
    );
  }

  if (loading) {
    return <PageLoading />;
  }

  if (loadError) {
    return (
      <PageMessage
        destructive
        message="客户资料加载失败，请返回客户列表重试。"
        onBack={backToList}
      />
    );
  }

  if (!customer) {
    return (
      <PageMessage
        message="客户不存在，或者当前账号没有查看权限。"
        onBack={backToList}
      />
    );
  }

  const defaultValues: CustomerFormValues = {
    name: customer.name,
    phone: customer.phone,
    wechat: customer.wechat ?? "",
    source: customer.source ?? "",
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回客户列表"
          onClick={backToList}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            编辑客户
          </h2>

          <p className="text-sm text-muted-foreground">
            修改客户基本资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>客户信息</CardTitle>

          <CardDescription>
            修改客户姓名、电话、微信号和客户来源
          </CardDescription>
        </CardHeader>

        <CardContent>
          <CustomerForm
            key={customer.id}
            defaultValues={defaultValues}
            submitText="保存修改"
            onSubmit={handleSubmit}
            onCancel={backToList}
          />
        </CardContent>
      </Card>
    </div>
  );
}
```

这里的实现方式与现有用户编辑页面保持一致：

1. 从 URL 获取客户 ID。
2. 通过 Service 查询客户详情。
3. 查询成功后回填表单。
4. 提交时调用 updateCustomer。
5. 保存成功后返回客户列表。

即使用户手动修改 URL 中的客户 ID，也无法绕过数据库 RLS。

---

## 十三、实现删除操作和操作权限控制

新建：

```text
src/modules/customers/components/CustomerRowActions.tsx
```

客户列表每一行都需要编辑和删除操作。

编辑按钮需要 `customers:update` 权限。

删除按钮需要 `customers:delete` 权限。

### 13.1 完整代码

```tsx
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
```

这里有两层权限控制：

第一层是前端：

```ts
can("customers:update")
```

和：

```ts
can("customers:delete")
```

决定按钮是否显示。

第二层是数据库：

```sql
customers_update_policy
```

和：

```sql
customers_delete_policy
```

决定操作是否真正允许执行。

前端隐藏按钮只是改善使用体验，数据库 RLS 才是最终的安全边界。

---

## 十四、把客户管理接入菜单和路由

业务页面已经完成，现在需要让用户能够进入客户管理。

### 14.1 修改菜单

打开：

```text
src/config/menu.ts
```

首先增加图标导入：

```ts
import {
  LayoutDashboard,
  ShieldCheck,
  Shield,
  ContactRound,
} from "lucide-react";
```

找到原来的：

```ts
{
  title: "业务管理",
  items: [
  ],
},
```

修改为：

```ts
{
  title: "业务管理",
  items: [
    {
      title: "客户管理",
      href: "/admin/customers",
      icon: ContactRound,
      permissionCode: "customers:list",
    },
  ],
},
```

这里继续使用 `permissionCode`。

用户没有 `customers:list` 权限时，左侧菜单不会显示客户管理。

### 14.2 修改路由

打开：

```text
src/router/routes.tsx
```

增加页面懒加载：

```tsx
const CustomerListPage = lazy(
  () => import("@/pages/admin/customers/CustomerListPage")
);

const CustomerCreatePage = lazy(
  () => import("@/pages/admin/customers/CustomerCreatePage")
);

const CustomerEditPage = lazy(
  () => import("@/pages/admin/customers/CustomerEditPage")
);
```

找到原来的客户管理占位路由：

```tsx
{
  path: "customers",
  element: (
    <ModulePlaceholder
      title="客户管理"
      description="管理平台客户资料和跟进记录"
    />
  ),
},
```

替换为：

```tsx
{
  path: "customers",
  element: guard(
    "customers:list",
    <CustomerListPage />
  ),
},
{
  path: "customers/new",
  element: guard(
    ["customers:list", "customers:create"],
    <CustomerCreatePage />
  ),
},
{
  path: "customers/:id/edit",
  element: guard(
    ["customers:list", "customers:update"],
    <CustomerEditPage />
  ),
},
```

这里有两层不同的控制：

- `RequirePermission` 控制用户是否能进入对应页面。
- 数据库 RLS 控制用户是否能读取或修改具体客户记录。

例如代理 A 即使手动访问代理 B 的客户编辑地址，也不能通过数据库查询和修改其他代理的客户。

---

## 十五、验证功能权限和数据权限

代码完成后，不要只使用超级管理员测试。

超级管理员拥有全部权限，很容易让我们误以为功能已经正确。

必须使用不同代理账号验证数据隔离。

### 15.1 准备测试账号

创建三个测试账号：

```text
超级管理员：admin

代理 A：agent_a

代理 B：agent_b
```

确保：

- admin 拥有 super_admin 角色。
- agent_a 拥有 agent 角色。
- agent_b 拥有 agent 角色。

代理角色已经默认拥有：

```text
customers:list
customers:create
customers:update
customers:delete
```

数据范围为：

```text
customers:view = own

customers:edit = own
```

### 15.2 验证新增客户

使用代理 A 登录。

新增：

```text
姓名：张三

电话：13800000001

微信：zhangsan

来源：朋友介绍
```

保存成功后，检查数据库：

```sql
SELECT
  name,
  phone,
  owner_user_id,
  created_by
FROM public.customers
WHERE phone = '13800000001';
```

预期：

```text
owner_user_id = 代理 A 的业务用户 ID

created_by = 代理 A 的业务用户 ID
```

再使用代理 B 新增一条客户记录。

此时数据库中有两条客户数据，分别属于两个代理。

### 15.3 验证代理数据隔离

使用代理 A 登录：

- 客户列表可以看到自己的客户。
- 看不到代理 B 的客户。
- 可以编辑自己的客户。
- 可以删除自己的客户。
- 不能通过修改 URL 查看代理 B 的客户详情。
- 不能通过直接调用数据库接口修改代理 B 的客户。
- 不能通过直接调用数据库接口删除代理 B 的客户。

使用代理 B 登录，执行相同测试。

两个代理的数据互不干扰。

### 15.4 验证超级管理员

使用超级管理员登录：

- 可以看到代理 A 的客户。
- 可以看到代理 B 的客户。
- 可以编辑代理 A 的客户。
- 可以编辑代理 B 的客户。
- 可以删除全部客户。

重点验证：

```sql
SELECT public.get_my_data_scope(
  'customers',
  'view'
);
```

超级管理员应该返回：

```text
all
```

再执行：

```sql
SELECT public.get_my_data_scope(
  'customers',
  'edit'
);
```

也应该返回：

```text
all
```

注意：这两个 SQL 必须在对应用户的认证上下文中执行。使用数据库所有者或管理员连接直接执行，不能代表普通用户登录后的权限结果。

### 15.5 验证功能权限

再创建一个自定义角色，只给它：

```text
customers:list
```

不分配：

```text
customers:create
customers:update
customers:delete
```

将一个测试用户分配给这个角色，并给它：

```text
customers:view = own
customers:edit = none
```

预期：

- 可以进入客户列表。
- 可以查看自己的客户。
- 看不到新增客户按钮。
- 看不到编辑按钮。
- 看不到删除按钮。
- 直接调用数据库修改接口仍然会被拒绝。

这一步验证了：

**功能权限和数据权限必须同时满足，缺少任何一项都不能执行对应操作。**

---

## 十六、本篇总结：第一次让 RBAC 真正服务于业务

到这里，我们已经完成了第一个真实业务模块：客户管理。

整个权限判断过程如下：

```text
用户登录
   │
   ▼
读取用户角色
   │
   ▼
读取功能权限
   │
   ├── 是否拥有 customers:list？
   │
   ▼
进入客户列表
   │
   ▼
查询 customers 表
   │
   ▼
数据库 RLS
   │
   ├── 是否有功能权限？
   │
   ├── 当前用户的数据范围是什么？
   │
   └── 当前客户属于谁？
   │
   ▼
返回允许访问的客户
```

本篇有三个重要设计原则。

**第一，客户归属不依赖代理层级。**

代理之间相互独立，只需要通过 `owner_user_id` 确定客户归属。

不需要建立代理上下级关系，也不需要为代理单独设计一套组织权限。

**第二，功能权限和数据权限分别解决不同问题。**

功能权限决定能不能新增、查看、修改、删除客户。

数据权限决定能对哪些客户执行这些操作。

例如代理 A 拥有客户删除权限，但数据范围是 own，那么代理 A 只能删除自己的客户。

**第三，数据权限由数据库最终执行。**

前端可以隐藏按钮，路由可以拦截访问，但真正的数据隔离必须由 RLS 保证。

Service 不需要重复判断代理角色，也不需要手动拼接 owner_user_id 条件。

数据库负责最终的数据访问控制。

### 下一篇的业务方向

客户管理只是整个英语教学业务的起点。

后续可以沿着真实业务流程继续建设：

```text
客户管理
   │
   ▼
代理跟进客户
   │
   ▼
促成成交
   │
   ▼
客户缴费
   │
   ▼
教务建立学员档案
   │
   ▼
教师开展教学
   │
   ▼
跟进学习效果
   │
   ▼
促成续费
```

需要注意，客户、学员、课程、课时和缴费是不同的业务对象，不能把所有业务都塞进 customers 表。

我们先把客户基本资料管理做好，下一步再围绕客户转化和学员建档设计业务衔接。

**软件开发不是先把所有功能堆出来，而是沿着业务实际发生的顺序，一步一步把业务在线化。**