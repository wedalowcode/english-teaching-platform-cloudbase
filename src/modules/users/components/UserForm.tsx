import { zodResolver } from "@hookform/resolvers/zod";

import {
  useForm,
  type UseFormReturn,
} from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormGrid from "@/components/common/form/FormGrid";

import FormInput from "@/components/common/form/FormInput";

import {
  userEditSchema,
  userFormSchema,
  type UserFormValues,
} from "@/modules/users/schema";

type UserFormProps = {
  defaultValues?: Partial<UserFormValues>;
  submitText?: string;
  emailDisabled?: boolean;
  onSubmit: (
    values: UserFormValues,
    form: UseFormReturn<UserFormValues>
  ) => Promise<void>;
  onCancel?: () => void;
};

export default function UserForm({
  defaultValues,
  submitText,
  emailDisabled = false,
  onSubmit,
  onCancel,
}: UserFormProps) {
  const form = useForm<UserFormValues>({
    // 邮箱只读时，邮箱不参与校验
    resolver: zodResolver(
      emailDisabled ? userEditSchema : userFormSchema
    ),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      ...defaultValues,
    },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={form.handleSubmit((values) =>
        onSubmit(values, form)
      )}
    >
      <FormGrid columns={2}>
        <FormInput
          control={form.control}
          name="name"
          label="姓名"
          required
          placeholder="请输入姓名"
          autoComplete="off"
        />

        <FormInput
          control={form.control}
          name="email"
          label="邮箱"
          type="email"
          required
          placeholder="请输入邮箱"
          autoComplete="off"
          disabled={emailDisabled}
        />

        <FormInput
          control={form.control}
          name="phone"
          label="手机号"
          type="tel"
          placeholder="请输入手机号（选填）"
          autoComplete="off"
        />
      </FormGrid>

      <FormFooter
        submitting={form.formState.isSubmitting}
        submitText={submitText}
        onCancel={onCancel}
      />
    </form>
  );
}