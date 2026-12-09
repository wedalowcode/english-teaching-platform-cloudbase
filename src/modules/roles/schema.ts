import { z } from "zod";

import { sanitizeKeyword } from "@/lib/db-utils";
import { uuidSchema } from "@/lib/validation";
// 角色列表查询参数
export const roleListQuerySchema = z.object({
  keyword: z
    .string()
    .default("")
    .transform(sanitizeKeyword),

  status: z
    .enum(["all", "active", "disabled"])
    .default("all"),

  page: z.number().int().min(1).default(1),

  pageSize: z.number().int().min(1).max(100).default(10),
});

// 成员候选查询参数：候选用户只有关键词和分页，没有状态筛选
export const roleMemberCandidateQuerySchema = z.object({
  keyword: z
    .string()
    .default("")
    .transform(sanitizeKeyword),

  page: z.number().int().min(1).default(1),

  pageSize: z.number().int().min(1).max(10).default(10),
});

// 角色表单校验
export const roleFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "角色编码至少需要2个字符")
    .max(50, "角色编码不能超过50个字符")
    .regex(
      /^[a-z][a-z0-9_]*$/,
      "角色编码必须以小写字母开头，只能包含小写字母、数字和下划线"
    ),

  name: z
    .string()
    .trim()
    .min(1, "请输入角色名称")
    .max(100, "角色名称不能超过100个字符"),

  description: z
    .string()
    .trim()
    .max(255, "角色描述不能超过255个字符"),
});

// 编辑表单：编码只读，不参与格式校验
export const roleEditSchema = roleFormSchema.extend({
  code: z.string(),
});

// 更新角色：只允许修改名称和描述
export const roleUpdateSchema = roleFormSchema.pick({
  name: true,
  description: true,
});

// 角色 ID 校验，和用户模块的写法保持一致
export const roleIdSchema = uuidSchema;

export type RoleFormValues = z.infer<typeof roleFormSchema>;

export type RoleUpdateValues = z.infer<typeof roleUpdateSchema>;

export const addRoleMembersSchema = z.object({
  roleId: roleIdSchema,

  userIds: z
    .array(uuidSchema)
    .min(1, "至少选择一名成员")
    .max(200, "一次最多添加200名成员"),
});

// 单个模块的数据范围校验
export const roleDataScopeItemSchema = z
  .object({
    module: z.string().min(1),

    view_scope: z.enum(["none", "own", "all"]),

    edit_scope: z.enum(["none", "own", "all"]),
  })
  .refine(
    (data) =>
      (data.view_scope === "none" &&
        data.edit_scope === "none") ||
      (data.view_scope === "own" &&
        (data.edit_scope === "none" ||
          data.edit_scope === "own")) ||
      data.view_scope === "all",
    {
      message: "修改范围不能超过查看范围",
      path: ["edit_scope"],
    }
  );

// 保存角色数据权限
export const roleDataScopesSchema = z
  .array(roleDataScopeItemSchema)
  .min(1);