import { z } from "zod";

// PostgreSQL UUID 通用校验
export const uuidSchema = z.uuid();