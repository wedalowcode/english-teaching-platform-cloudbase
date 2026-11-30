import type { Auth } from "@cloudbase/js-sdk/auth";

import { cloudbase } from "@/lib/cloudbase";

// cloudbase.auth 的类型是 v2 App 与 v3 Auth 的交叉类型，
// 调用时会命中 v2 的旧签名（如 signOut 返回 void | SignoutResponse），
// 这里按运行时实际的 v3 实例收窄，业务侧即可直接使用 v3 文档写法
export const auth = cloudbase.auth as unknown as Auth;
