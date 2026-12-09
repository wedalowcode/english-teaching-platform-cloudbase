-- 1. 创建业务用户状态枚举
CREATE TYPE public.business_user_status AS ENUM (
  'pending',
  'active',
  'disabled'
);

-- 2. 创建业务用户表
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  auth_user_id VARCHAR(64),

  name VARCHAR(100) NOT NULL,

  email VARCHAR(255) NOT NULL,

  phone VARCHAR(30),

  status public.business_user_status
    NOT NULL DEFAULT 'pending',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. 邮箱去空格、转小写后唯一
CREATE UNIQUE INDEX users_email_normalized_uq
ON public.users (LOWER(BTRIM(email)));

-- 4. 一个认证账号最多关联一个业务用户
CREATE UNIQUE INDEX users_auth_user_id_uq
ON public.users (auth_user_id)
WHERE auth_user_id IS NOT NULL;

-- 5. 开启行级安全
ALTER TABLE public.users
ENABLE ROW LEVEL SECURITY;

-- 6. 收回普通角色对整张表的直接访问权限
REVOKE ALL ON TABLE public.users
FROM anon, authenticated;