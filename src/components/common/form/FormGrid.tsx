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