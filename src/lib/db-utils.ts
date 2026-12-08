// 清洗 or() 过滤表达式里的搜索关键词
// 逗号、括号、引号等字符会破坏过滤表达式，通配符 % 和 _ 会改变匹配含义
export function sanitizeKeyword(value: string) {
  return value.replace(/[,()"%_*\\]/g, "").trim();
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