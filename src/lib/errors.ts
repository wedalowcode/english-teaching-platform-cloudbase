// 前端统一业务错误
// code 用于稳定识别错误类型，message 可以直接展示给用户
export class AppError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);

    this.name = "AppError";

    this.code = code;
  }
}

// 数据库函数通过 RAISE EXCEPTION 抛出的错误码
// PostgREST 只暴露 message 字符串，这里按错误码映射成业务错误
export function mapDatabaseError(
  error: { message: string },
  messages: Record<string, string>
): AppError {
  for (const [code, message] of Object.entries(messages)) {
    if (error.message.includes(code)) {
      return new AppError(code, message);
    }
  }

  return new AppError("DATABASE_ERROR", error.message);
}
