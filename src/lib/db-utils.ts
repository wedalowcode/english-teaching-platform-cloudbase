// 清洗 or() 过滤表达式里的搜索关键词
// 逗号、括号、引号等字符会破坏过滤表达式，通配符 % 和 _ 会改变匹配含义
export function sanitizeKeyword(value: string) {
  return value.replace(/[,()"%_*\\]/g, "").trim();
}

// 构造 or(...) 里的 ilike 过滤表达式
// 关键词在这里再清洗一次，避免绕过 schema 直接调用 service 时注入过滤表达式
// 清洗后为空时返回 null，调用方跳过本次过滤
export function buildIlikeOr(
  keyword: string,
  fields: string[]
): string | null {
  const value = sanitizeKeyword(keyword);

  if (!value) {
    return null;
  }

  return fields
    .map((field) => `${field}.ilike.%${value}%`)
    .join(",");
}

// 判断是否是唯一约束冲突
export function isUniqueViolation(error: {
  message: string;
  code?: unknown;
}) {
  return (
    String(error.code) === "23505" ||
    /duplicate key|unique/i.test(error.message)
  );
}

// RLS 下没有权限的更新不会报错，只会影响 0 行。
// 更新之后读回记录并校验，确认变更确实生效。
export async function assertUpdated<T>(
  fetch: () => Promise<T | null>,
  predicate: (row: T) => boolean,
  message = "记录不存在或无权操作"
): Promise<void> {
  const row = await fetch();

  if (!row || !predicate(row)) {
    throw new Error(message);
  }
}

// 删除之后读回记录，确认记录确实已经不存在
export async function assertRemoved<T>(
  fetch: () => Promise<T | null>,
  message = "记录不存在或无权操作"
): Promise<void> {
  const row = await fetch();

  if (row) {
    throw new Error(message);
  }
}

// cloudbase.rdb() 的类型被声明成了 MySQL 客户端（IMySqlClient），
// 但运行时返回的其实是 PG 客户端（PostgrestClient，支持 rpc），
// 这里按运行时实际的接口收窄
export type RdbRpcClient = {
  rpc: <T>(
    fn: string,
    args?: Record<string, unknown>
  ) => Promise<{
    data: T | null;
    error: { message: string } | null;
  }>;
};