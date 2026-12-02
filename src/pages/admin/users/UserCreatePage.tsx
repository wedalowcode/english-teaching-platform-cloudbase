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

import UserForm from "@/modules/users/components/UserForm";

import type { UserFormValues } from "@/modules/users/schema";

import {
  createUser,
  UserEmailExistsError,
} from "@/modules/users/service";

export default function UserCreatePage() {
  const navigate = useNavigate();

  async function handleSubmit(
    values: UserFormValues,
    form: UseFormReturn<UserFormValues>
  ) {
    try {
      await createUser(values);

      toast.success("用户新增成功");

      // 返回用户列表
      // 页面重新挂载后会自动重新查询数据
      navigate("/admin/users", {
        replace: true,
      });
    } catch (error) {
      // 邮箱重复：把错误直接显示在邮箱字段下方
      if (error instanceof UserEmailExistsError) {
        form.setError("email", {
          message: error.message,
        });

        return;
      }

      toast.error(
        error instanceof Error
          ? error.message
          : "用户新增失败"
      );
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回用户列表"
          onClick={() => navigate("/admin/users")}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            新增用户
          </h2>

          <p className="text-sm text-muted-foreground">
            创建平台业务用户资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>

          <CardDescription>
            请填写用户的基本资料，姓名和邮箱为必填项
          </CardDescription>
        </CardHeader>

        <CardContent>
          <UserForm
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin/users")}
          />
        </CardContent>
      </Card>
    </div>
  );
}