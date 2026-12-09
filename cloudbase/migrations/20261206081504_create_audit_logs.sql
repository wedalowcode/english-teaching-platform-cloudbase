CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 操作者的认证账号 ID。管理员 SQL、迁移等没有登录身份的操作为空
  actor_auth_user_id VARCHAR(64),

  -- 被操作的对象类型，例如 roles
  target_type VARCHAR(50) NOT NULL,

  -- 被操作的对象 ID
  target_id TEXT NOT NULL,

  -- insert、update、delete
  action VARCHAR(20) NOT NULL,

  -- 变更前后的完整内容
  before_data JSONB,
  after_data JSONB,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_logs_target_idx
ON public.audit_logs (target_type, target_id, created_at DESC);

CREATE INDEX audit_logs_actor_idx
ON public.audit_logs (actor_auth_user_id, created_at DESC);

-- 浏览器端不能直接读写审计日志
ALTER TABLE public.audit_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.audit_logs
FROM anon, authenticated;

-- 通用审计触发器函数
CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor TEXT;
  v_before JSONB;
  v_after JSONB;
BEGIN
  -- 通过 REST 访问时可以取到操作者
  -- 管理员 SQL、迁移等没有登录身份时，记为空
  BEGIN
    v_actor := auth.uid()::text;
  EXCEPTION WHEN OTHERS THEN
    v_actor := NULL;
  END;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_before := to_jsonb(OLD);
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_after := to_jsonb(NEW);
  END IF;

  -- 除了更新时间之外没有变化的更新，不记录
  IF TG_OP = 'UPDATE'
     AND (v_before - 'updated_at') = (v_after - 'updated_at') THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.audit_logs (
    actor_auth_user_id,
    target_type,
    target_id,
    action,
    before_data,
    after_data
  )
  VALUES (
    v_actor,
    TG_TABLE_NAME,
    COALESCE(v_after ->> 'id', v_before ->> 'id'),
    LOWER(TG_OP),
    v_before,
    v_after
  );

  RETURN NULL;
END;
$$;

-- 触发器函数不需要被任何人直接调用
REVOKE EXECUTE ON FUNCTION public.write_audit_log()
FROM PUBLIC, anon, authenticated;

-- 给角色表挂上审计触发器
CREATE TRIGGER trg_roles_audit
AFTER INSERT OR UPDATE OR DELETE ON public.roles
FOR EACH ROW
EXECUTE FUNCTION public.write_audit_log();