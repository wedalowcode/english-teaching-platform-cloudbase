import {
  LayoutDashboard,
  Users,
  Handshake,
  GraduationCap,
  BookOpen,
  CalendarDays,
  Wallet,
  ShieldCheck,
  Shield,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

export type MenuItem = {
  title: string;
  href: string;
  icon: LucideIcon;
};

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
      },
    ],
  },
  {
    title: "业务管理",
    items: [
      {
        title: "客户管理",
        href: "/admin/customers",
        icon: Users,
      },
      {
        title: "代理管理",
        href: "/admin/agents",
        icon: Handshake,
      },
      {
        title: "学员管理",
        href: "/admin/students",
        icon: GraduationCap,
      },
      {
        title: "教师管理",
        href: "/admin/teachers",
        icon: Users,
      },
      {
        title: "课程管理",
        href: "/admin/courses",
        icon: BookOpen,
      },
      {
        title: "课时管理",
        href: "/admin/lessons",
        icon: CalendarDays,
      },
      {
        title: "财务管理",
        href: "/admin/finance",
        icon: Wallet,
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
      },
      {
        title: "角色管理",
        href: "/admin/roles",
        icon: Shield,
      },
      {
        title: "日志管理",
        href: "/admin/logs",
        icon: Shield,
      },
    ],
  },
];
