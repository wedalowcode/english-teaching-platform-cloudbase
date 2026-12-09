import { z } from "zod";

import { sanitizeKeyword } from "@/lib/db-utils";

import { uuidSchema } from "@/lib/validation";

// 客户列表查询参数
export const customerListQuerySchema = z.object({
  keyword: z
    .string()
    .default("")
    .transform(sanitizeKeyword),

  status: z.string().default("all"),

  page: z.number().int().min(1).default(1),

  pageSize: z.number().int().min(1).max(100).default(10),
});

// 客户基本资料校验
export const customerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请输入客户姓名")
    .max(100, "客户姓名不能超过100个字符"),

  phone: z
    .string()
    .trim()
    .min(1, "请输入联系电话")
    .regex(
      /^[0-9+()\-\s]{6,30}$/,
      "请输入正确的联系电话"
    ),

  wechat: z
    .string()
    .trim()
    .max(100, "微信号不能超过100个字符"),

  source: z
    .string()
    .trim()
    .max(100, "客户来源不能超过100个字符"),
});

// 编辑时使用相同的资料校验规则
export const customerUpdateSchema = customerFormSchema;

export const customerIdSchema = uuidSchema;

export type CustomerFormValues =
  z.infer<typeof customerFormSchema>;