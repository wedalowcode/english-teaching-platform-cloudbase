import { NavLink, useLocation } from "react-router";

import { GraduationCap } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

import { Button } from "@/components/ui/button";

import { adminMenuGroups } from "@/config/menu";

import { usePermissions } from "@/contexts/PermissionContext";

export default function AppSidebar() {
  const location = useLocation();

  const {
    can,
    loading,
    error,
    hasRole,
    refresh,
  } = usePermissions();

  function isMenuActive(href: string) {
    if (href === "/admin") {
      return location.pathname === "/admin";
    }

    return (
      location.pathname === href || location.pathname.startsWith(`${href}/`)
    );
  }

  // 默认拒绝：只有声明为 public 或拥有对应权限的菜单才显示
  const visibleGroups = adminMenuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.public ? true : can(item.permissionCode)
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg">
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <GraduationCap className="size-5" />
              </div>

              <div className="flex flex-col gap-0.5 leading-none">
                <span className="font-semibold">英语教学平台</span>
                <span className="text-xs text-muted-foreground">管理系统</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {loading && (
          <div className="p-4 text-sm text-muted-foreground">
            正在加载权限...
          </div>
        )}

        {!loading && error && (
          <div className="space-y-2 p-4">
            <p className="text-sm text-destructive">
              权限加载失败，请重试。
            </p>

            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
            >
              重新加载
            </Button>
          </div>
        )}

        {!loading && !error && !hasRole && (
          <div className="p-4 text-sm text-muted-foreground">
            当前账号尚未分配角色，请联系管理员。
          </div>
        )}

        {!loading &&
          !error &&
          hasRole &&
          visibleGroups.map((group) => (
            <SidebarGroup key={group.title}>
              <SidebarGroupLabel>{group.title}</SidebarGroupLabel>

              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isMenuActive(item.href);

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={item.title}
                        render={<NavLink to={item.href} />}
                      >
                        <Icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
