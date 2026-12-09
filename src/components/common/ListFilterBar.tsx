import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

type ListFilterBarProps = {
  children: ReactNode;
};

// 列表页筛选条的统一样式容器
export default function ListFilterBar({
  children,
}: ListFilterBarProps) {
  return (
    <Card className="flex-row flex-wrap items-center gap-3 p-4">
      {children}
    </Card>
  );
}
