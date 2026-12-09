import { useState, type SyntheticEvent } from "react";

import { Link, useNavigate } from "react-router";

import { GraduationCap } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { Button } from "@/components/ui/button";

import { auth } from "@/lib/auth";

import { useAuth } from "@/contexts/AuthContext";

export default function LoginPage() {
  const navigate = useNavigate();

  const { refreshSession } = useAuth();

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [pending, setPending] = useState(false);

  const [error, setError] = useState("");

  async function handleSubmit(
    event: SyntheticEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setPending(true);

    try {
      const { error } = await auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        throw new Error(error.message);
      }

      // 同步登录后的会话状态
      await refreshSession();

      // 登录成功，进入管理后台
      navigate("/admin", {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "登录失败，请稍后重试"
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="size-7" />
          </div>

          <CardTitle className="text-2xl">
            英语教学平台
          </CardTitle>

          <CardDescription>
            使用邮箱和密码登录管理系统
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            className="space-y-5"
            onSubmit={handleSubmit}
          >
            <div className="space-y-2">
              <Label htmlFor="email">
                邮箱
              </Label>

              <Input
                id="email"
                type="email"
                placeholder="请输入邮箱地址"
                autoComplete="email"
                required
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">
                密码
              </Label>

              <Input
                id="password"
                type="password"
                placeholder="请输入登录密码"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
              />
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={pending}
            >
              {pending ? "正在登录..." : "登录"}
            </Button>

            <div className="text-center text-sm text-muted-foreground">
              还没有账号？
              <Link
                to="/register"
                className="ml-1 font-medium text-primary hover:underline"
              >
                注册账号
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}