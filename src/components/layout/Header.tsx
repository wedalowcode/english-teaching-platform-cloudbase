import { useNavigate } from "react-router";

import { useAuth } from "@/contexts/AuthContext";

import { useBusinessUser } from "@/contexts/BusinessUserContext";

import { Bell, LogOut, Search } from "lucide-react";

import { useLocation } from "react-router";

import { SidebarTrigger } from "@/components/ui/sidebar";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";

import { Button } from "@/components/ui/button";

import { Separator } from "@/components/ui/separator";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { adminMenuGroups } from "@/config/menu";

export default function Header() {
  const location = useLocation();

  const currentMenu = adminMenuGroups
    .flatMap((group) => group.items)
    .find((item) => item.href === location.pathname);

  const pageTitle = currentMenu?.title ?? "管理后台";

  const { user, signOut } = useAuth();

  const { businessUser } = useBusinessUser();

  const navigate = useNavigate();

  const displayName =
    businessUser?.name ?? user?.email ?? "已登录用户";

  const avatarText = displayName.charAt(0).toUpperCase();

  async function handleLogout() {
    try {
      await signOut();

      navigate("/login", {
        replace: true,
      });
    } catch (error) {
      console.error("退出登录失败:", error);
    }
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b px-6">
      <div className="flex items-center gap-4">
        <SidebarTrigger />

        <Separator orientation="vertical" className="h-6" />

        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="搜索">
          <Search />
        </Button>

        <Button variant="ghost" size="icon" aria-label="通知">
          <Bell />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="账户菜单"
            className="flex items-center gap-2 rounded-md p-1 pr-2 outline-hidden ring-ring transition-colors hover:bg-accent focus-visible:ring-2"
          >
            <Avatar className="size-8">
              <AvatarFallback>{avatarText}</AvatarFallback>
            </Avatar>

            <span className="hidden text-sm font-medium sm:inline">
              {displayName}
            </span>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem disabled>{displayName}</DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={() => void handleLogout()}>
              <LogOut />
              退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
