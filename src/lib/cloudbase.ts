import cloudbaseSDK from "@cloudbase/js-sdk";

import type { RdbRpcClient } from "./db-utils";

export const cloudbase = cloudbaseSDK.init({
  env: import.meta.env.VITE_CLOUDBASE_ENV_ID,
  region: import.meta.env.VITE_CLOUDBASE_REGION,
  accessKey: import.meta.env.VITE_CLOUDBASE_ACCESS_KEY,
});

// CloudBase JS SDK 把 rdb() 的类型声明成了 MySQL 客户端，
// 但当前环境实际是 PostgreSQL，运行时支持 rpc 调用。
// 统一在这里做一次类型收窄，业务代码不要再写 as unknown as。
export type AppDatabase = ReturnType<typeof cloudbase.rdb> &
  RdbRpcClient;

export function rdb(): AppDatabase {
  return cloudbase.rdb() as unknown as AppDatabase;
}

// 仅用于本篇的临时验证，验证完成后立刻删除
if (import.meta.env.DEV) {
  (window as unknown as { __cb: typeof cloudbase }).__cb =
    cloudbase;
}