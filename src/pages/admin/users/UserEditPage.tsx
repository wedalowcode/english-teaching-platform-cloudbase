import { useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router";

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
  getUserById,
  updateUser,
} from "@/modules/users/service";

import type { UserDetail } from "@/modules/users/types";

export default function UserEditPage() {
  const navigate = useNavigate();

  const { id } = useParams();

  const [user, setUser] = useState<UserDetail | null>(null);

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  // 加载用户资料
  useEffect(() => {
    // 路由里没有 id 时，下面会直接显示“用户不存在”
    if (!id) return;

    let cancelled = false;

    async function loadUser(userId: string) {
      setLoading(true);
      setLoadError(false);

      try {
        const result = await getUserById(userId);

        if (cancelled) return;

        setUser(result);
      } catch (error) {
        if (cancelled) return;

        toast.error(
          error instanceof Error
            ? error.message
            : "用户资料加载失败"
        );

        setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadUser(id);

    return () => {
      cancelled = true;
    };
  }, [id]);

  // 提交用户修改
  async function handleSubmit(values: UserFormValues) {
    if (!id) return;

    try {
      // 只传入允许修改的字段
      await updateUser(id, {
        name: values.name,
        phone: values.phone,
      });

      toast.success("用户资料更新成功");

      navigate("/admin/users", {
        replace: true,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "用户资料更新失败"
      );
    }
  }

  function backToList() {
    navigate("/admin/users");
  }

  // 地址里没有用户 ID
  if (!id) {
    return (
      <PageMessage
        message="用户不存在。"
        onBack={backToList}
      />
    );
  }

  // 加载中
  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        正在加载用户资料...
      </div>
    );
  }

  // 加载失败
  if (loadError) {
    return (
      <PageMessage
        destructive
        message="用户资料加载失败，请返回用户列表重试。"
        onBack={backToList}
      />
    );
  }

  // 用户不存在，或者没有查看权限
  if (!user) {
    return (
      <PageMessage
        message="用户不存在，或者当前账号没有查看权限。"
        onBack={backToList}
      />
    );
  }

  // 将数据库中的 null 转换为空字符串
  const defaultValues: UserFormValues = {
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="返回用户列表"
          onClick={backToList}
        >
          <ArrowLeft />
        </Button>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            编辑用户
          </h2>

          <p className="text-sm text-muted-foreground">
            修改用户的基本资料
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>

          <CardDescription>
            可以修改姓名和手机号，邮箱暂不支持修改
          </CardDescription>
        </CardHeader>

        <CardContent>
          <UserForm
            key={user.id}
            defaultValues={defaultValues}
            emailDisabled
            submitText="保存修改"
            onSubmit={handleSubmit}
            onCancel={backToList}
          />
        </CardContent>
      </Card>
    </div>
  );
}

// 页面级的提示信息，用于加载失败、用户不存在等情况
function PageMessage({
  message,
  destructive = false,
  onBack,
}: {
  message: string;
  destructive?: boolean;
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <p
        className={
          destructive
            ? "text-sm text-destructive"
            : "text-sm text-muted-foreground"
        }
      >
        {message}
      </p>

      <Button variant="outline" onClick={onBack}>
        返回用户列表
      </Button>
    </div>
  );
}