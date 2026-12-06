import { useEffect, useState } from "react";

import type { UseFormReturn } from "react-hook-form";

import { useNavigate, useParams } from "react-router";

import { toast } from "sonner";

import { ArrowLeft } from "lucide-react";

import PageMessage from "@/components/common/PageMessage";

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
  getRoleById,
  RoleExistsError,
  updateRole,
} from "@/modules/roles/service";

import type { RoleDetail } from "@/modules/roles/types";

export default function RoleEditPage() {
  const navigate = useNavigate();

  const { id } = useParams();

  const [role, setRole] = useState<RoleDetail | null>(null);

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    // 路由里没有 id 时，下面会直接显示“角色不存在”
    if (!id) return;

    let cancelled = false;

    async function loadRole(roleId: string) {
      setLoading(true);
      setLoadError(false);

      try {
        const result = await getRoleById(roleId);

        if (cancelled) return;

        setRole(result);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "角色信息加载失败"
        );

        setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRole(id);

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSubmit(
    values: RoleFormValues,
    form: UseFormReturn<RoleFormValues>
  ) {
    if (!id) return;

    try {
      // 只传入允许修改的字段
      await updateRole(id, {
        name: values.name,
        description: values.description,
      });

      toast.success("角色更新成功");

      navigate("/admin/roles", {
        replace: true,
      });
    } catch (error) {
      if (error instanceof RoleExistsError && error.field) {
        form.setError(error.field, {
          message: error.message,
        });

        return;
      }

      toast.error(
        error instanceof Error
          ? error.message
          : "角色更新失败"
      );
    }
  }

  function backToList() {
    navigate("/admin/roles");
  }

  if (!id) {
    return (
      <PageMessage
        message="角色不存在。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        正在加载角色信息...
      </div>
    );
  }

  if (loadError) {
    return (
      <PageMessage
        destructive
        message="角色信息加载失败，请返回角色列表重试。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  if (!role) {
    return (
      <PageMessage
        message="角色不存在，或者当前账号没有查看权限。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  // 将数据库中的 null 转换为空字符串
  const defaultValues: RoleFormValues = {
    code: role.code,
    name: role.name,
    description: role.description ?? "",
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回角色列表"
          onClick={backToList}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            编辑角色
          </h2>

          <p className="text-sm text-muted-foreground">
            修改角色名称和描述
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>角色信息</CardTitle>

          <CardDescription>
            角色编码创建后不能修改
          </CardDescription>
        </CardHeader>

        <CardContent>
          <RoleForm
            key={role.id}
            defaultValues={defaultValues}
            codeDisabled
            submitText="保存修改"
            onSubmit={handleSubmit}
            onCancel={backToList}
          />
        </CardContent>
      </Card>
    </div>
  );
}