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