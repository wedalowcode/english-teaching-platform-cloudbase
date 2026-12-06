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