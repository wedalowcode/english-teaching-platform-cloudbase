import { Skeleton } from "@/components/ui/skeleton";

// 页面级加载骨架，避免各页面重复手写占位样式
export default function PageLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
