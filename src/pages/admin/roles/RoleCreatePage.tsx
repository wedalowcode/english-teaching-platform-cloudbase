import type { UseFormReturn } from "react-hook-form";

import { useNavigate } from "react-router";

import { toast } from "sonner";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import RoleForm from "@/modules/roles/components/RoleForm";

import type { RoleFormValues } from "@/modules/roles/schema";

import {
  createRole,
  RoleExistsError,
} from "@/modules/roles/service";

export default function RoleCreatePage() {
  const navigate = useNavigate();

  async function handleSubmit(
    values: RoleFormValues,
    form: UseFormReturn<RoleFormValues>
  ) {
    try {
      await createRole(values);

      toast.success("角色新增成功");

      navigate("/admin/roles", {
        replace: true,
      });
    } catch (error) {
      // 编码或名称重复：把错误显示在对应的输入框下面
      if (error instanceof RoleExistsError && error.field) {
        form.setError(error.field, {
          message: error.message,
        });

        return;
      }

      toast.error(
        error instanceof Error
          ? error.message
          : "角色新增失败"
      );
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回角色列表"
          onClick={() => navigate("/admin/roles")}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            新增角色
          </h2>

          <p className="text-sm text-muted-foreground">
            创建平台业务角色
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>角色信息</CardTitle>

          <CardDescription>
            请填写角色编码、角色名称和角色描述
          </CardDescription>
        </CardHeader>

        <CardContent>
          <RoleForm
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin/roles")}
          />
        </CardContent>
      </Card>
    </div>
  );
}