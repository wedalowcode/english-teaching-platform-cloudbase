CREATE TABLE public.user_status_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 被操作的业务用户
  user_id UUID NOT NULL,

  -- 执行操作的管理员（认证账号 ID）
  operator_auth_user_id VARCHAR(64) NOT NULL,

  action VARCHAR(20) NOT NULL
    CHECK (action IN ('enable', 'disable')),

  from_status public.business_user_status NOT NULL,

  to_status public.business_user_status NOT NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX user_status_logs_user_id_idx
ON public.user_status_logs (user_id, created_at DESC);

-- 开启 RLS，并且不给浏览器端角色任何权限
-- 日志只由云函数写入
ALTER TABLE public.user_status_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_status_logs
FROM anon, authenticated;