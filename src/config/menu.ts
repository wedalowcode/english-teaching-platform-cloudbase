import {
  LayoutDashboard,
  ShieldCheck,
  Shield,
  ContactRound,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import type { PermissionCode } from "@/modules/permissions/constants";

type MenuBase = {
  title: string;
  href: string;
  icon: LucideIcon;
};

export type MenuItem =
  | (MenuBase & {
      permissionCode: PermissionCode;
      public?: never;
    })
  | (MenuBase & {
      public: true;
      permissionCode?: never;
    });

export type MenuGroup = {
  title: string;
  items: MenuItem[];
};

export const adminMenuGroups: MenuGroup[] = [
  {
    title: "工作台",
    items: [
      {
        title: "数据概览",
        href: "/admin",
        icon: LayoutDashboard,
        public: true,
      },
    ],
  },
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
  {
    title: "系统管理",
    items: [
      {
        title: "用户管理",
        href: "/admin/users",
        icon: ShieldCheck,
        permissionCode: "users:list",
      },
      {
        title: "角色管理",
        href: "/admin/roles",
        icon: Shield,
        permissionCode: "roles:list",
      },
    ],
  },
];
