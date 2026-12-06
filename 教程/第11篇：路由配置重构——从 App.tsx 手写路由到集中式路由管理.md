@[TOC](目录)

# 一、为什么要重构路由？

前面已经完成了用户管理的多个功能：

- 用户列表
- 用户新增
- 用户编辑
- 用户启用和禁用
- 用户密码重置

随着功能增加，项目中的页面也越来越多。

打开 `src/App.tsx`，可以看到目前所有路由都直接写在这个文件里。

每增加一个页面，都需要完成两件事情：

1. 在文件顶部 `import` 页面组件。
2. 在 `<Routes>` 中增加对应的 `<Route>`。

例如用户管理目前有三个页面：

```tsx
import UserListPage from "@/pages/admin/users/UserListPage";

import UserCreatePage from "@/pages/admin/users/UserCreatePage";

import UserEditPage from "@/pages/admin/users/UserEditPage";
```

然后再配置对应的路由：

```tsx
<Route path="users" element={<UserListPage />} />

<Route path="users/new" element={<UserCreatePage />} />

<Route path="users/:id/edit" element={<UserEditPage />} />
```

现在页面还不算多，手动维护没有太大问题。

但是后面还要开发：

- 客户管理
- 代理管理
- 学员管理
- 教师管理
- 课程管理
- 课时管理
- 财务管理

每个模块还会继续增加列表、新增、编辑、详情等页面。

如果一直把所有路由写在 `App.tsx` 中，这个文件就会越来越长。

更重要的是，`App.tsx` 本来应该负责应用的入口组织，而不是承担所有页面的路由定义。

本篇要做一次结构调整：

1. 新建 `src/router/routes.tsx`，集中管理路由配置。
2. 使用 `RouteObject` 类型描述路由。
3. 使用 `useRoutes` 根据配置生成页面。
4. 使用 `React.lazy` 实现页面按需加载。
5. 使用 `Suspense` 处理页面加载过程中的等待状态。

最终希望达到的效果：

**以后增加页面，只需要在路由配置中登记，不再需要修改 App.tsx。**

# 二、先理解几个基础概念

正式修改代码之前，先把几个概念弄明白。

## 2.1 什么是路由？

我们平时访问一个网站，浏览器地址栏中会出现不同的 URL。

例如：

```text
/login
/admin
/admin/users
/admin/users/new
/admin/users/123/edit
```

这些地址分别代表不同的页面。

路由就是建立 URL 与页面组件之间的对应关系。

可以理解为：

```text
浏览器访问地址
       │
       ▼
   路由系统
       │
       ▼
 根据 URL 匹配路由
       │
       ▼
   渲染对应页面
```

例如：

```tsx
<Route
  path="/admin/users"
  element={<UserListPage />}
/>
```

这段代码表示：

当用户访问 `/admin/users` 时，路由系统渲染 `UserListPage` 组件。

这里有两个重要属性：

- `path`：表示匹配的 URL。
- `element`：表示匹配成功后要渲染的 React 元素。

## 2.2 什么是嵌套路由？

观察当前项目的页面结构：

```text
/admin
├── 首页
├── 用户管理
├── 用户新增
├── 用户编辑
├── 客户管理
├── 代理管理
└── 学员管理
```

这些页面有一个共同点：都需要使用管理后台的整体布局。

管理后台布局包含：

- 左侧导航菜单
- 顶部导航栏
- 页面内容区域

如果每个页面都重复编写这套结构，就会产生大量重复代码。

所以我们把公共布局提取成 `AdminLayout`，让它成为其他页面的父级路由。

```tsx
<Route path="/admin" element={<AdminLayout />}>
  <Route index element={<DashboardPage />} />

  <Route path="users" element={<UserListPage />} />

  <Route path="customers" element={<CustomerListPage />} />
</Route>
```

这里的关系是：

```text
/admin
  │
  └── AdminLayout
        │
        ├── index       首页
        ├── users       用户列表
        └── customers   客户列表
```

访问 `/admin/users` 时，先匹配 `/admin`，渲染 `AdminLayout`，再匹配子路由 `users`。

子页面最终显示在 `AdminLayout` 中的 `Outlet` 位置。

打开：

`src/components/layout/AdminLayout.tsx`

可以看到：

```tsx
import { Outlet } from "react-router";

export default function AdminLayout() {
  return (
    <SidebarProvider>
      <AppSidebar />

      <SidebarInset className="min-w-0">
        <Header />

        <main className="flex flex-1 flex-col gap-6 p-6">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
```

这里的 `<Outlet />` 就是子路由页面的显示位置。

它不是一个普通的业务组件，而是 React Router 提供的嵌套路由出口。

## 2.3 什么是 RouteObject？

之前我们使用 JSX 的方式配置路由：

```tsx
<Routes>
  <Route path="/admin" element={<AdminLayout />}>
    <Route path="users" element={<UserListPage />} />
  </Route>
</Routes>
```

这种写法是把路由关系直接写在 JSX 中。

但是路由本质上是一组配置数据。

例如：

```tsx
{
  path: "/admin",
  element: <AdminLayout />,
  children: [
    {
      path: "users",
      element: <UserListPage />,
    },
  ],
}
```

它表达的路由关系与前面的 JSX 完全一样。

React Router 提供了 `RouteObject` 类型，用来描述这种路由配置对象。

我们可以把多个路由对象放进一个数组：

```tsx
import type { RouteObject } from "react-router";

const routes: RouteObject[] = [
  {
    path: "/admin",
    element: <AdminLayout />,
    children: [
      {
        path: "users",
        element: <UserListPage />,
      },
    ],
  },
];
```

这里需要理解两个 TypeScript 知识点。

**第一，类型导入。**

```tsx
import type { RouteObject } from "react-router";
```

`RouteObject` 是一个 TypeScript 类型，不是运行时需要执行的函数或组件。

使用 `import type` 表示只导入类型信息。

**第二，数组类型。**

```tsx
const routes: RouteObject[] = [];
```

`RouteObject[]` 表示数组中的每一项都必须符合 `RouteObject` 类型。

这可以让 TypeScript 帮助我们检查路由配置是否正确。

例如，某个路由的 `path`、`element`、`children` 写错时，就有机会在开发阶段发现问题。

## 2.4 什么是 useRoutes？

既然已经把路由写成了数组，如何让 React Router 根据这个数组渲染页面？

这就要用到 `useRoutes`。

```tsx
const element = useRoutes(routes);
```

`useRoutes` 接收路由配置数组，根据当前浏览器地址匹配路由，最后返回对应的 React 元素。

它与之前的 `<Routes>`、`<Route>` 本质上都是用来完成路由匹配和页面渲染，只是配置方式不同。

可以这样理解：

| 写法 | 作用 |
|---|---|
| `<Routes>` | 路由容器 |
| `<Route>` | 声明一条路由 |
| `RouteObject` | 用对象描述路由 |
| `useRoutes()` | 根据路由配置生成页面 |

本篇选择 `RouteObject + useRoutes`，是因为它更适合把路由配置独立到一个文件中。

# 三、理解页面懒加载

路由配置独立之后，还可以进一步优化页面加载方式。

## 3.1 现在的页面是如何加载的？

目前 `App.tsx` 使用普通的静态导入：

```tsx
import UserListPage from "@/pages/admin/users/UserListPage";

import UserCreatePage from "@/pages/admin/users/UserCreatePage";
```

这种写法叫静态导入。

构建项目时，打包工具会分析这些模块之间的依赖关系，并将它们纳入构建产物。

如果页面越来越多，初始加载需要处理的代码也会越来越多。

但实际上，用户打开网站时，不一定马上访问所有页面。

例如：

- 打开登录页面，不需要马上使用用户编辑页面。
- 打开用户列表，不需要马上加载课程管理页面。
- 打开客户管理，也不需要马上加载财务管理页面。

所以我们可以采用按需加载。

## 3.2 React.lazy 是什么？

React 提供了 `lazy` 函数，可以让组件在真正需要渲染时再加载。

先看普通导入：

```tsx
import UserListPage from "@/pages/admin/users/UserListPage";
```

再看懒加载：

```tsx
import { lazy } from "react";

const UserListPage = lazy(
  () => import("@/pages/admin/users/UserListPage")
);
```

这里出现了两个新的知识点。

**第一，动态 import。**

```tsx
import("@/pages/admin/users/UserListPage")
```

与普通的静态 `import` 不同，动态 `import()` 会返回一个 Promise。

可以理解为：

告诉浏览器，需要这个模块时再去加载它。

Vite 在构建时会根据这种动态导入关系进行代码分割。

**第二，React.lazy。**

```tsx
lazy(() => import("模块路径"))
```

`lazy` 接收一个返回 Promise 的函数。

当 React 真正需要渲染这个组件时，才会触发模块加载。

这里有一个要求：

被 `React.lazy` 加载的模块需要提供默认导出。

例如：

```tsx
export default function UserListPage() {
  return <div>用户列表</div>;
}
```

当前项目的页面组件本身就是默认导出，因此不需要修改页面文件。

## 3.3 为什么需要 Suspense？

页面通过网络加载时，不可能保证瞬间完成。

如果组件还没有加载完成，React 需要知道应该显示什么内容。

这就要用到 `Suspense`。

```tsx
import { Suspense } from "react";

<Suspense fallback={<div>页面加载中...</div>}>
  <UserListPage />
</Suspense>
```

这里：

- `Suspense`：负责处理子组件尚未准备完成的情况。
- `fallback`：组件加载完成之前展示的内容。

当页面组件加载完成后，React 会自动用真正的页面替换加载提示。

可以把它理解为：

```text
用户访问 /admin/users
          │
          ▼
  React 匹配用户列表路由
          │
          ▼
  lazy 开始加载 UserListPage
          │
          ▼
  Suspense 显示加载提示
          │
          ▼
  页面组件加载完成
          │
          ▼
  显示用户列表
```

注意：本篇使用的是 `React.lazy`，它负责延迟加载 React 页面组件。不是使用 React Router 自身的 route `lazy` 属性，两者是不同的机制。

# 四、创建路由配置文件

理解了上面的概念，现在开始修改项目。

首先在 `src` 下新建 `router` 文件夹。

再在里面创建：

`src/router/routes.tsx`

目录调整后：

```text
src/
├── router/
│   └── routes.tsx
│
├── components/
│   ├── auth/
│   ├── common/
│   ├── layout/
│   └── ui/
│
├── contexts/
├── lib/
├── modules/
└── pages/
```

## 4.1 导入路由需要的基础组件

在 `routes.tsx` 中首先写入：

```tsx
import { lazy } from "react";

import {
  Navigate,
  type RouteObject,
} from "react-router";

import AdminLayout from "@/components/layout/AdminLayout";

import {
  GuestOnly,
  RequireAuth,
} from "@/components/auth/AuthGuard";
```

这里有三类内容：

- `lazy`：React 提供的页面懒加载函数。
- `Navigate`：用于路由跳转和重定向。
- `RouteObject`：路由配置对象的 TypeScript 类型。

`AdminLayout` 和 `AuthGuard` 暂时采用普通导入。

为什么不把它们也懒加载？

因为它们承担的是路由结构和访问控制职责。当前项目页面数量还不多，先保持路由骨架清晰，页面组件则按需加载。

## 4.2 配置登录和注册页面

继续增加：

```tsx
// 登录和注册页面
const LoginPage = lazy(
  () => import("@/pages/auth/LoginPage")
);

const RegisterPage = lazy(
  () => import("@/pages/auth/RegisterPage")
);
```

这里不再直接导入页面组件，而是通过 `lazy` 创建延迟加载的组件。

## 4.3 配置管理后台页面

增加：

```tsx
// 管理后台页面
const DashboardPage = lazy(
  () => import("@/pages/admin/DashboardPage")
);

const ModulePlaceholder = lazy(
  () => import("@/pages/admin/ModulePlaceholder")
);
```

`ModulePlaceholder` 是当前用于展示尚未开发模块的占位页面。

它会在多个路由中复用，但只需要声明一次。

## 4.4 配置用户管理页面

增加：

```tsx
// 用户管理页面
const UserListPage = lazy(
  () => import("@/pages/admin/users/UserListPage")
);

const UserCreatePage = lazy(
  () => import("@/pages/admin/users/UserCreatePage")
);

const UserEditPage = lazy(
  () => import("@/pages/admin/users/UserEditPage")
);
```

至此，所有页面组件都已经完成声明。

这里要注意：

**页面组件的声明只是告诉系统如何加载页面，并不代表所有页面现在就会被加载。**

只有路由匹配并且真正需要渲染对应组件时，才会触发懒加载。

# 五、建立统一路由配置

现在把之前写在 `App.tsx` 中的路由关系迁移到 `routes.tsx`。

继续在文件中增加：

```tsx
// 路由配置
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Navigate to="/admin" replace />,
  },

  // 未登录用户才能访问
  {
    element: <GuestOnly />,
    children: [
      {
        path: "/login",
        element: <LoginPage />,
      },
      {
        path: "/register",
        element: <RegisterPage />,
      },
    ],
  },

  // 登录用户才能访问
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/admin",
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: "users",
            element: <UserListPage />,
          },
          {
            path: "users/new",
            element: <UserCreatePage />,
          },
          {
            path: "users/:id/edit",
            element: <UserEditPage />,
          },
          {
            path: "customers",
            element: (
              <ModulePlaceholder
                title="客户管理"
                description="管理平台客户资料和跟进记录"
              />
            ),
          },
          {
            path: "agents",
            element: (
              <ModulePlaceholder
                title="代理管理"
                description="管理合作代理及代理业务"
              />
            ),
          },
          {
            path: "students",
            element: (
              <ModulePlaceholder
                title="学员管理"
                description="管理学员档案和学习信息"
              />
            ),
          },
          {
            path: "teachers",
            element: (
              <ModulePlaceholder
                title="教师管理"
                description="管理教师资料和教学安排"
              />
            ),
          },
          {
            path: "courses",
            element: (
              <ModulePlaceholder
                title="课程管理"
                description="管理课程内容和课程安排"
              />
            ),
          },
          {
            path: "lessons",
            element: (
              <ModulePlaceholder
                title="课时管理"
                description="管理课程课时和上课记录"
              />
            ),
          },
          {
            path: "finance",
            element: (
              <ModulePlaceholder
                title="财务管理"
                description="管理平台收入、支出和结算"
              />
            ),
          },
        ],
      },
    ],
  },

  // 未匹配路由
  {
    path: "*",
    element: <Navigate to="/admin" replace />,
  },
];
```

这就是完整的路由配置。

下面重点解释几个地方。

## 5.1 为什么 GuestOnly 和 RequireAuth 没有 path？

例如：

```tsx
{
  element: <GuestOnly />,
  children: [
    {
      path: "/login",
      element: <LoginPage />,
    },
  ],
}
```

这里的父级路由没有 `path`。

这叫作路径布局路由。

它不需要匹配一个具体 URL，而是用于组织子路由。

`GuestOnly` 内部通过 `Outlet` 决定是否展示子页面。

如果用户已经登录，就跳转到 `/admin`；如果没有登录，就允许访问登录和注册页面。

`RequireAuth` 也是同样的原理，只不过它负责检查登录状态、业务账号状态等条件。

我们没有改变原来的认证逻辑，只是把路由配置换了一种组织形式。

## 5.2 为什么 AdminLayout 下面使用 children？

```tsx
{
  path: "/admin",
  element: <AdminLayout />,
  children: [
    {
      index: true,
      element: <DashboardPage />,
    },
    {
      path: "users",
      element: <UserListPage />,
    },
  ],
}
```

因为管理后台的所有页面都共享 `AdminLayout`。

使用嵌套路由后，访问 `/admin/users` 时：

1. 匹配 `/admin`。
2. 渲染 `AdminLayout`。
3. 匹配子路由 `users`。
4. 在 `AdminLayout` 的 `Outlet` 中显示 `UserListPage`。

这样左侧导航和顶部导航不需要在每个页面中重复编写。

## 5.3 index: true 表示什么？

```tsx
{
  index: true,
  element: <DashboardPage />,
}
```

它表示父级 `/admin` 的默认子页面。

所以访问：

```text
/admin
```

就会显示 DashboardPage。

如果访问：

```text
/admin/users
```

则会显示 UserListPage。

`index` 路由不需要再写一个 `path`。

## 5.4 为什么子路由不写完整路径？

例如：

```tsx
{
  path: "/admin",
  children: [
    {
      path: "users",
      element: <UserListPage />,
    },
  ],
}
```

这里的 `users` 是相对于父级路由的路径。

最终访问地址是：

```text
/admin/users
```

如果写成：

```tsx
path: "users/new"
```

最终地址就是：

```text
/admin/users/new
```

这种方式能够让路由层级更加清晰。

## 5.5 :id 是什么？

```tsx
{
  path: "users/:id/edit",
  element: <UserEditPage />,
}
```

这里的 `:id` 是动态路由参数。

例如：

```text
/admin/users/1001/edit
/admin/users/1002/edit
```

这两个地址都可以匹配同一个页面组件。

页面可以通过 `useParams` 获取当前用户 ID。

我们之前的用户编辑功能已经使用了这种方式，这次不需要修改。

# 六、修改 App.tsx

路由配置已经独立出来了。

接下来修改：

`src/App.tsx`

将原来的内容全部替换为：

```tsx
import { Suspense } from "react";

import { useRoutes } from "react-router";

import { routes } from "@/router/routes";

import { Toaster } from "@/components/ui/sonner";

export default function App() {
  const element = useRoutes(routes);

  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
            页面加载中...
          </div>
        }
      >
        {element}
      </Suspense>

      <Toaster position="top-center" richColors />
    </>
  );
}
```

现在 `App.tsx` 只做三件事：

1. 读取路由配置。
2. 根据当前 URL 生成对应的页面。
3. 处理懒加载期间的等待状态。

重点看这一行：

```tsx
const element = useRoutes(routes);
```

它接收我们刚才创建的路由配置数组。

不再需要在 `App.tsx` 中逐个导入页面，也不需要手写一堆 `<Route>`。

再看：

```tsx
<Suspense fallback={...}>
  {element}
</Suspense>
```

它负责处理懒加载页面的等待状态。

当页面还没有加载完成时，显示“页面加载中...”。

页面加载完成后，就显示真正的页面。

注意：这里的 `Suspense` 放在整个路由树外层，因此切换到尚未加载的页面时，等待期间会显示统一的加载界面，管理后台布局也会暂时被替换。对于当前项目先采用这种简单方案，后续如果需要保持侧边栏始终显示，可以把 Suspense 边界进一步下沉到布局内部。

# 七、检查 main.tsx，不要重复创建路由容器

最后检查：

`src/main.tsx`

当前项目代码是：

```tsx
import { StrictMode } from "react";

import { createRoot } from "react-dom/client";

import { BrowserRouter } from "react-router";

import App from "./App";

import { AuthProvider } from "@/contexts/AuthContext";

import {
  BusinessUserProvider,
} from "@/contexts/BusinessUserContext";

import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BusinessUserProvider>
          <App />
        </BusinessUserProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
```

这里不需要修改。

为什么？

因为 `BrowserRouter` 已经在 `main.tsx` 中创建了。

它负责提供浏览器地址与路由上下文。

`useRoutes` 必须在 `BrowserRouter` 提供的路由上下文中使用。

当前组件层级是：

```text
BrowserRouter
    │
    ├── AuthProvider
    │
    ├── BusinessUserProvider
    │
    └── App
          │
          └── useRoutes
                │
                └── routes
```

因此不能在 `App.tsx` 中再套一层 `BrowserRouter`。

否则就会形成重复的路由容器，导致路由上下文出现问题。

# 八、以后增加页面怎么做？

这才是本次重构真正希望达到的效果。

假设下一步要增加一个课程详情页面。

第一步，新建页面文件：

```text
src/pages/admin/courses/CourseDetailPage.tsx
```

第二步，在 `src/router/routes.tsx` 中声明懒加载组件：

```tsx
const CourseDetailPage = lazy(
  () => import("@/pages/admin/courses/CourseDetailPage")
);
```

第三步，在课程管理的 children 中增加路由：

```tsx
{
  path: "courses/:id",
  element: <CourseDetailPage />,
},
```

完成。

不需要修改 `App.tsx`。

不需要修改 `main.tsx`。

不需要修改 `BrowserRouter`。

以后所有页面都遵循同样的方式：创建页面组件，然后在统一路由配置中登记。

需要注意，新增页面仍然需要在路由配置中声明一次。这不是缺点，而是有意保留的显式管理。我们要解决的是路由散落在应用入口的问题，而不是让系统在没有明确规则的情况下自动猜测业务路由。

# 九、为什么不使用自动扫描生成路由？

可能有人会想到：

既然每次增加页面还需要写一条 `lazy` 声明和路由配置，能不能让 Vite 自动扫描 `pages` 目录？

Vite 确实提供了：

```tsx
import.meta.glob()
```

它可以扫描匹配的文件，并动态导入模块。

但当前项目不建议这样做。

原因是页面文件和路由之间并不是简单的一一对应关系。

例如：

- `LoginPage` 只能让未登录用户访问。
- `DashboardPage` 必须经过 `RequireAuth`。
- `UserEditPage` 有动态路由参数。
- 所有管理后台页面都要共享 `AdminLayout`。
- 某些页面需要重定向，某些页面需要嵌套布局。

这些都是明确的业务规则。

如果仅仅根据文件名自动生成路由，就还需要另外设计一套规则来描述权限、布局和路径。

最终反而可能让系统更复杂。

**当前项目采用显式路由配置更合适：页面可以独立开发，但页面如何进入系统、需要什么访问条件，必须由路由配置明确说明。**

# 十、运行验证

完成修改后，打开终端。

## 10.1 启动开发服务器

```bash
pnpm dev
```

检查以下页面：

| 访问地址 | 预期结果 |
|---|---|
| `/` | 跳转到 `/admin` |
| `/login` | 显示登录页面 |
| `/register` | 显示注册页面 |
| `/admin` | 显示管理后台首页 |
| `/admin/users` | 显示用户列表 |
| `/admin/users/new` | 显示用户新增页面 |
| `/admin/users/123/edit` | 显示用户编辑页面 |
| `/admin/customers` | 显示客户管理占位页面 |
| `/admin/agents` | 显示代理管理占位页面 |
| `/admin/students` | 显示学员管理占位页面 |

## 10.2 验证访问控制

还需要验证原来的认证逻辑没有受到影响：

1. 未登录状态访问 `/admin/users`，应该跳转到登录页面。
2. 未登录状态访问 `/login`，可以正常显示登录页面。
3. 已登录状态访问 `/login`，应该跳转到 `/admin`。
4. 登录成功后，访问用户管理页面，应该正常显示。
5. 业务账号未开通、被停用或存在异常时，仍然由原来的 `RequireAuth` 进行拦截。

这部分尤其重要。

我们只是调整了路由的组织形式，并没有重新实现身份认证。

## 10.3 验证页面懒加载

打开浏览器开发者工具：

1. 进入 Network。
2. 选择 JS 资源。
3. 刷新页面。
4. 观察页面切换时是否加载新的 JavaScript 资源。

生产环境构建后，Vite 会将动态导入的模块拆分成独立代码块。

注意：开发模式和生产模式的资源组织方式可能不同，最终应以构建产物为准。

## 10.4 执行代码检查

在项目根目录执行：

```bash
pnpm lint
```

然后：

```bash
pnpm build
```

两项都应该通过。

如果 TypeScript 报错，优先检查：

- 页面组件是否使用默认导出。
- `RouteObject` 是否正确导入。
- `routes` 中的路由对象是否符合类型定义。
- 页面路径是否拼写正确。
- `App.tsx` 是否正确使用 `Suspense`。

# 总结

本篇完成了一次路由架构重构。

改造前：

```text
App.tsx
  │
  ├── import 登录页面
  ├── import 注册页面
  ├── import 用户列表
  ├── import 用户新增
  ├── import 用户编辑
  ├── import 客户管理
  ├── import 代理管理
  │
  └── 手写所有 Route
```

改造后：

```text
main.tsx
  │
  └── BrowserRouter
        │
        └── App.tsx
              │
              ├── useRoutes(routes)
              │
              └── Suspense
                     │
                     └── routes.tsx
                           │
                           ├── 登录路由
                           ├── 注册路由
                           └── 管理后台路由
                                 │
                                 ├── 首页
                                 ├── 用户管理
                                 ├── 客户管理
                                 ├── 代理管理
                                 └── 学员管理
```

这次主要掌握了五个知识点：

| 知识点 | 解决的问题 |
|---|---|
| RouteObject | 用对象描述路由关系 |
| children | 建立父子路由和公共布局 |
| useRoutes | 根据配置生成页面 |
| React.lazy | 页面按需加载 |
| Suspense | 处理页面加载过程中的等待状态 |

最重要的不是少写了多少行代码，而是明确了职责：

- `main.tsx`：负责应用启动和全局 Provider。
- `App.tsx`：负责读取路由并组织渲染。
- `routes.tsx`：负责维护 URL、页面组件和访问控制之间的关系。
- 页面组件：负责具体的业务界面。

**一个功能越来越多的系统，不能把所有事情都堆积在入口文件中。把变化频繁的业务配置从应用入口中分离出来，是项目从简单 Demo 走向可持续维护的重要一步。**
