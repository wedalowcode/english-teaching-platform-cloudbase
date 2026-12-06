import { zodResolver } from "@hookform/resolvers/zod";

import {
  useForm,
  type UseFormReturn,
} from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormGrid from "@/components/common/form/FormGrid";

import FormInput from "@/components/common/form/FormInput";

import {
  roleEditSchema,
  roleFormSchema,
  type RoleFormValues,
} from "@/modules/roles/schema";

type RoleFormProps = {
  defaultValues?: Partial<RoleFormValues>;
  submitText?: string;
  codeDisabled?: boolean;
  onSubmit: (
    values: RoleFormValues,
    form: UseFormReturn<RoleFormValues>
  ) => Promise<void>;
  onCancel?: () => void;
};

export default function RoleForm({
  defaultValues,
  submitText,
  codeDisabled = false,
  onSubmit,
  onCancel,
}: RoleFormProps) {
  const form = useForm<RoleFormValues>({
    // 编码只读时，编码不参与校验
    resolver: zodResolver(
      codeDisabled ? roleEditSchema : roleFormSchema
    ),
    defaultValues: {
      code: "",
      name: "",
      description: "",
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
          name="code"
          label="角色编码"
          required
          placeholder="例如 reading_coach"
          description="只能使用小写字母、数字和下划线，创建后不能修改"
          autoComplete="off"
          disabled={codeDisabled}
        />

        <FormInput
          control={form.control}
          name="name"
          label="角色名称"
          required
          placeholder="例如 阅读教练"
          autoComplete="off"
        />

        <FormInput
          control={form.control}
          name="description"
          label="角色描述"
          placeholder="简单描述角色的业务身份"
          autoComplete="off"
          className="md:col-span-2"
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