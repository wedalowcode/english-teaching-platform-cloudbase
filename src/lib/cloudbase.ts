import cloudbaseSDK from "@cloudbase/js-sdk";

export const cloudbase = cloudbaseSDK.init({
  env: import.meta.env.VITE_CLOUDBASE_ENV_ID,
  region: import.meta.env.VITE_CLOUDBASE_REGION,
  accessKey: import.meta.env.VITE_CLOUDBASE_ACCESS_KEY,
});

// 仅用于本篇的临时验证，验证完成后立刻删除
if (import.meta.env.DEV) {
  (window as unknown as { __cb: typeof cloudbase }).__cb =
    cloudbase;
}