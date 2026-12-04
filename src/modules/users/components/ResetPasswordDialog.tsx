import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { useForm } from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormInput from "@/components/common/form/FormInput";

import type { RefObject } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  resetPasswordSchema,
  type ResetPasswordValues,
} from "@/modules/users/schema";

type ResetPasswordDialogProps = {
  open: boolean;
  userName: string;
  // 弹窗关闭后，焦点返回到这个元素
  finalFocus?: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
  // 提交新密码。失败时由调用方提示，并且保持弹窗打开
  onSubmit: (password: string) => Promise<void>;
};

export default function ResetPasswordDialog({
  open,
  userName,
  finalFocus = null,
  onOpenChange,
  onSubmit,
}: ResetPasswordDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(password: string) {
    setSubmitting(true);

    try {
      await onSubmit(password);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // 提交期间不允许关闭
        if (!submitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>重置用户密码</DialogTitle>

          <DialogDescription>
            正在重置用户「{userName}」的登录密码。设置完成后，
            请通过安全的方式把新密码告知用户，并提醒用户尽快修改。
          </DialogDescription>
        </DialogHeader>

        {/* 只在弹窗打开时才渲染表单，每次打开都是全新的表单 */}
        {open && (
          <ResetPasswordForm
            onSubmit={handleSubmit}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (password: string) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    // 每次输入都实时校验
    mode: "onChange",
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={form.handleSubmit((values) =>
        onSubmit(values.password)
      )}
    >
      <div className="space-y-4">
        <FormInput
          control={form.control}
          name="password"
          label="新密码"
          type="password"
          required
          autoComplete="new-password"
          placeholder="请输入新密码"
          description="8～32位，至少包含大写字母、小写字母、数字、特殊字符中的三类，不能包含空白字符。"
          onValueChange={() => {
            // 修改新密码后，重新校验确认密码是否一致
            if (form.getValues("confirmPassword")) {
              void form.trigger("confirmPassword");
            }
          }}
        />

        <FormInput
          control={form.control}
          name="confirmPassword"
          label="确认新密码"
          type="password"
          required
          autoComplete="new-password"
          placeholder="请再次输入新密码"
        />
      </div>

      <FormFooter
        submitting={form.formState.isSubmitting}
        submitDisabled={!form.formState.isValid}
        submitText="确认重置"
        submittingText="正在重置..."
        onCancel={onCancel}
      />
    </form>
  );
}