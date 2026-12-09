-- 1. 表和索引改名
ALTER TABLE public.user_status_logs
RENAME TO user_operation_logs;

ALTER INDEX public.user_status_logs_user_id_idx
RENAME TO user_operation_logs_user_id_idx;

-- 2. 删除 action 字段上原有的 CHECK 约束
-- 约束的名字由数据库自动生成，这里按定义查找，避免写死名字
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.user_operation_logs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%action%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.user_operation_logs DROP CONSTRAINT %I',
      c.conname
    );
  END LOOP;
END;
$$;

-- 3. 增加新的 CHECK 约束
ALTER TABLE public.user_operation_logs
ADD CONSTRAINT user_operation_logs_action_check
CHECK (action IN ('enable', 'disable', 'reset_password'));

-- 4. 重置密码没有状态变化，状态列允许为空
ALTER TABLE public.user_operation_logs
ALTER COLUMN from_status DROP NOT NULL,
ALTER COLUMN to_status DROP NOT NULL;