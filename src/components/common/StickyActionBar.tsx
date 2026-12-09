import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

type StickyActionBarProps = {
  children: ReactNode;
};

// 页面底部固定操作栏，权限页的各类保存条统一使用
export default function StickyActionBar({
  children,
}: StickyActionBarProps) {
  return (
    <Card className="sticky bottom-0 z-10 flex-row flex-wrap items-center justify-between gap-3 bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
      {children}
    </Card>
  );
}
