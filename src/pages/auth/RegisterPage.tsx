import {
  useRef,
  useState,
  type SyntheticEvent,
} from "react";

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

type VerifyOtp = (params: {
  token: string;
}) => Promise<{
  error: {
    message: string;
  } | null;
}>;

export default function RegisterPage() {
  const navigate = useNavigate();

  const { refreshSession } = useAuth();

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [code, setCode] = useState("");

  const [step, setStep] = useState<"form" | "verify">(
    "form"
  );

  const [pending, setPending] = useState(false);

  const [error, setError] = useState("");

  const verifyOtpRef = useRef<VerifyOtp | null>(null);

  async function handleRegister(
    event: SyntheticEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");

    if (password !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }

    setPending(true);

    try {
      const { data, error } = await auth.signUp({
        email,
        password,
      });

      if (error) {
        throw new Error(error.message);
      }

      if (!data?.verifyOtp) {
        throw new Error(
          "注册请求成功，但没有获取到验证码验证方法，请检查 SDK 版本"
        );
      }

      // 保存本次注册返回的验证码验证函数
      verifyOtpRef.current = data.verifyOtp;

      // 切换到验证码输入步骤
      setStep("verify");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "注册失败，请稍后重试"
      );
    } finally {
      setPending(false);
    }
  }

  async function handleVerify(
    event: SyntheticEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");

    if (!verifyOtpRef.current) {
      setError("请先完成注册信息提交");
      return;
    }

    setPending(true);

    try {
      const { error } = await verifyOtpRef.current({
        token: code,
      });

      if (error) {
        throw new Error(error.message);
      }

      // 验证成功后同步登录状态
      await refreshSession();

      // 注册完成并自动登录
      navigate("/admin", {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "验证码验证失败，请重试"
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
            创建账号
          </CardTitle>

          <CardDescription>
            {step === "form"
              ? "使用邮箱注册英语教学平台"
              : "请输入邮箱收到的验证码"}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {step === "form" ? (
            <form
              className="space-y-5"
              onSubmit={handleRegister}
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
                  设置密码
                </Label>

                <Input
                  id="password"
                  type="password"
                  placeholder="请输入登录密码"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">
                  确认密码
                </Label>

                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="请再次输入密码"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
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
                {pending ? "正在提交..." : "注册账号"}
              </Button>

              <div className="text-center text-sm text-muted-foreground">
                已有账号？
                <Link
                  to="/login"
                  className="ml-1 font-medium text-primary hover:underline"
                >
                  返回登录
                </Link>
              </div>
            </form>
          ) : (
            <form
              className="space-y-5"
              onSubmit={handleVerify}
            >
              <Alert>
                <AlertDescription>
                  验证码已发送至：
                  <span className="font-medium text-foreground">
                    {" "}{email}
                  </span>
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                <Label htmlFor="code">
                  邮箱验证码
                </Label>

                <Input
                  id="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="请输入邮箱验证码"
                  required
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value)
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
                {pending ? "正在验证..." : "验证并完成注册"}
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={pending}
                onClick={() => {
                  setStep("form");
                  setCode("");
                  setError("");
                  verifyOtpRef.current = null;
                }}
              >
                返回修改注册信息
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}