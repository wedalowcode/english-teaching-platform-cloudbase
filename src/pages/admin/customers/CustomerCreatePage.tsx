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

import CustomerForm from "@/modules/customers/components/CustomerForm";

import type {
  CustomerFormValues,
} from "@/modules/customers/schema";

import {
  createCustomer,
} from "@/modules/customers/service";

export default function CustomerCreatePage() {
  const navigate = useNavigate();

  async function handleSubmit(
    values: CustomerFormValues
  ) {
    try {
      await createCustomer(values);

      toast.success("客户新增成功");

      navigate("/admin/customers", {
        replace: true,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "客户新增失败"
      );
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回客户列表"
          onClick={() => navigate("/admin/customers")}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            新增客户
          </h2>

          <p className="text-sm text-muted-foreground">
            创建客户基本资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>客户信息</CardTitle>

          <CardDescription>
            姓名和联系电话为必填项
          </CardDescription>
        </CardHeader>

        <CardContent>
          <CustomerForm
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin/customers")}
          />
        </CardContent>
      </Card>
    </div>
  );
}