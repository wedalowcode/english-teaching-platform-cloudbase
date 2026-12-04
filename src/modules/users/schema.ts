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

// 密码规则
// 长度 8～32 位、四类字符至少包含三类：来自 CloudBase 官方文档
// 不能包含空白字符：本项目的约束
// 必须和云函数 adminUser 中的 validatePassword 保持一致
const PASSWORD_CATEGORY_PATTERNS = [
  /[a-z]/,
  /[A-Z]/,
  /[0-9]/,
  /[^A-Za-z0-9\s]/,
];

export const passwordSchema = z
  .string()
  .min(8, "密码长度必须在8～32位之间")
  .max(32, "密码长度必须在8～32位之间")
  .refine((value) => !/\s/.test(value), "密码不能包含空白字符")
  .refine(
    (value) =>
      PASSWORD_CATEGORY_PATTERNS.filter((pattern) =>
        pattern.test(value)
      ).length >= 3,
    "密码至少包含大写字母、小写字母、数字、特殊字符中的三类"
  );

// 重置密码表单：新密码 + 确认密码
export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "请再次输入新密码"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "两次输入的密码不一致",
  });

export type ResetPasswordValues = z.infer<
  typeof resetPasswordSchema
>;