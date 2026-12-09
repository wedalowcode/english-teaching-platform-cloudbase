import { useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router";

import { toast } from "sonner";

import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

import PageLoading from "@/components/common/PageLoading";

import PageMessage from "@/components/common/PageMessage";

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
  getCustomerById,
  updateCustomer,
} from "@/modules/customers/service";

import type {
  CustomerDetail,
} from "@/modules/customers/types";

export default function CustomerEditPage() {
  const navigate = useNavigate();

  const { id } = useParams();

  const [customer, setCustomer] =
    useState<CustomerDetail | null>(null);

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    async function loadCustomer(customerId: string) {
      setLoading(true);
      setLoadError(false);

      try {
        const result = await getCustomerById(customerId);

        if (cancelled) return;

        setCustomer(result);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "客户资料加载失败"
        );

        setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCustomer(id);

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSubmit(
    values: CustomerFormValues
  ) {
    if (!id) return;

    try {
      await updateCustomer(id, values);

      toast.success("客户资料更新成功");

      navigate("/admin/customers", {
        replace: true,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "客户资料更新失败"
      );
    }
  }

  function backToList() {
    navigate("/admin/customers");
  }

  if (!id) {
    return (
      <PageMessage
        message="客户不存在。"
        onBack={backToList}
      />
    );
  }

  if (loading) {
    return <PageLoading />;
  }

  if (loadError) {
    return (
      <PageMessage
        destructive
        message="客户资料加载失败，请返回客户列表重试。"
        onBack={backToList}
      />
    );
  }

  if (!customer) {
    return (
      <PageMessage
        message="客户不存在，或者当前账号没有查看权限。"
        onBack={backToList}
      />
    );
  }

  const defaultValues: CustomerFormValues = {
    name: customer.name,
    phone: customer.phone,
    wechat: customer.wechat ?? "",
    source: customer.source ?? "",
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回客户列表"
          onClick={backToList}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            编辑客户
          </h2>

          <p className="text-sm text-muted-foreground">
            修改客户基本资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>客户信息</CardTitle>

          <CardDescription>
            修改客户姓名、电话、微信号和客户来源
          </CardDescription>
        </CardHeader>

        <CardContent>
          <CustomerForm
            key={customer.id}
            defaultValues={defaultValues}
            submitText="保存修改"
            onSubmit={handleSubmit}
            onCancel={backToList}
          />
        </CardContent>
      </Card>
    </div>
  );
}