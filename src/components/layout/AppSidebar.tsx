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

import { adminMenuGroups } from "@/config/menu";

import { useBusinessUser } from "@/contexts/BusinessUserContext";

export default function AppSidebar() {
  const location = useLocation();
  const { businessUser } = useBusinessUser();
  function isMenuActive(href: string) {
    if (href === "/admin") {
      return location.pathname === "/admin";
    }

    return (
      location.pathname === href || location.pathname.startsWith(`${href}/`)
    );
  }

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
        {adminMenuGroups
          .filter((group) => {
            if (group.title === "系统管理") {
              return businessUser?.is_admin === true;
            }

            return true;
          })
          .map((group) => (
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
