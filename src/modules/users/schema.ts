import { z } from "zod";

// or() 的参数是按 PostgreSQL 语法拼接的字符串，
// 逗号、括号、引号等字符会破坏过滤表达式，
// 通配符 % 和 _ 也会改变匹配含义，所以先把它们去掉
const sanitizeKeyword = (value: string) =>
  value.replace(/[,()"%_*\\]/g, "").trim();

export const userListQuerySchema = z.object({
  keyword: z
    .string()
    .default("")
    .transform(sanitizeKeyword),
  status: z
    .enum(["all", "pending", "active", "disabled"])
    .default("all"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(10),
});

// 用户表单校验（新增和下一篇的编辑共用）
export const userFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请输入姓名")
    .max(100, "姓名不能超过100个字符"),

  email: z
    .string()
    .trim()
    .min(1, "请输入邮箱")
    .max(255, "邮箱不能超过255个字符")
    .pipe(z.email("请输入正确的邮箱地址")),

  phone: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        /^[0-9+()\-\s]{6,30}$/.test(value),
      "请输入正确的手机号"
    ),
});

// 从 Zod Schema 推导表单数据类型
export type UserFormValues = z.infer<typeof userFormSchema>;

// 用户 ID 校验
// 地址栏里的参数不可信，查询数据库前先校验格式
export const userIdSchema = z.uuid();

// 用户编辑表单校验
// 邮箱在编辑时只读，不参与格式校验
export const userEditSchema = userFormSchema.extend({
  email: z.string(),
});

// 用户资料更新只允许修改姓名和手机号
export const userUpdateSchema = userFormSchema.pick({
  name: true,
  phone: true,
});

export type UserUpdateValues = z.infer<
  typeof userUpdateSchema
>;