import { zodResolver } from "@hookform/resolvers/zod";

import {
  useForm,
  type UseFormReturn,
} from "react-hook-form";

import FormFooter from "@/components/common/form/FormFooter";

import FormGrid from "@/components/common/form/FormGrid";

import FormInput from "@/components/common/form/FormInput";

import {
  customerFormSchema,
  type CustomerFormValues,
} from "@/modules/customers/schema";

type CustomerFormProps = {
  defaultValues?: Partial<CustomerFormValues>;

  submitText?: string;

  onSubmit: (
    values: CustomerFormValues,
    form: UseFormReturn<CustomerFormValues>
  ) => Promise<void>;

  onCancel?: () => void;
};

export default function CustomerForm({
  defaultValues,
  submitText,
  onSubmit,
  onCancel,
}: CustomerFormProps) {
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),

    defaultValues: {
      name: "",
      phone: "",
      wechat: "",
      source: "",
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
          label="客户姓名"
          required
          placeholder="请输入客户姓名"
        />

        <FormInput
          control={form.control}
          name="phone"
          label="联系电话"
          required
          type="tel"
          placeholder="请输入联系电话"
        />

        <FormInput
          control={form.control}
          name="wechat"
          label="微信号"
          placeholder="请输入微信号"
        />

        <FormInput
          control={form.control}
          name="source"
          label="客户来源"
          placeholder="例如：朋友介绍、线上推广"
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