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

// 下一篇新增、编辑用户时，在这里继续追加表单的校验规则：
// export const userFormSchema = z.object({ ... });