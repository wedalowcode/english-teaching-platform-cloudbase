-- 基线 01：清空本应用对象（仅用于空库或可重建的开发库）
-- 不会触碰 auth schema 与 CloudBase 内置对象。
-- 注意：该文件会删除 public 下的业务表和数据，生产库请勿执行。

-- 1. 业务表（含历史表名，便于旧开发库重置）
DROP TABLE IF EXISTS public.role_data_scopes CASCADE;
DROP TABLE IF EXISTS public.role_permissions CASCADE;
DROP TABLE IF EXISTS public.permissions CASCADE;
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.user_operation_logs CASCADE;
DROP TABLE IF EXISTS public.user_status_logs CASCADE;
DROP TABLE IF EXISTS public.roles CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

-- 2. 函数（包含已废弃的历史函数，避免旧库残留）
DROP FUNCTION IF EXISTS public.rpc_get_app_session() CASCADE;
DROP FUNCTION IF EXISTS public.rpc_sync_my_business_user() CASCADE;
DROP FUNCTION IF EXISTS public.save_role_permissions(UUID, UUID[], UUID[]) CASCADE;
DROP FUNCTION IF EXISTS public.save_user_roles(UUID, UUID[]) CASCADE;
DROP FUNCTION IF EXISTS public.save_role_data_scopes(UUID, JSONB) CASCADE;
DROP FUNCTION IF EXISTS public.get_my_data_scope(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.can_access_module_row(TEXT, TEXT, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.get_my_permission_codes() CASCADE;
DROP FUNCTION IF EXISTS public.has_permission(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.user_has_permission(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public._user_has_permission_internal(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.has_active_role() CASCADE;
DROP FUNCTION IF EXISTS public.is_super_admin() CASCADE;
DROP FUNCTION IF EXISTS public.is_super_admin_role(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.is_active_user() CASCADE;
DROP FUNCTION IF EXISTS public.is_active_admin() CASCADE;
DROP FUNCTION IF EXISTS public.current_business_user_id() CASCADE;
DROP FUNCTION IF EXISTS public.current_auth_uid() CASCADE;
DROP FUNCTION IF EXISTS public.guard_super_admin_membership() CASCADE;
DROP FUNCTION IF EXISTS public.protect_last_super_admin() CASCADE;
DROP FUNCTION IF EXISTS public.protect_last_active_super_admin() CASCADE;
DROP FUNCTION IF EXISTS public.protect_last_active_admin() CASCADE;
DROP FUNCTION IF EXISTS public.protect_super_admin_permissions() CASCADE;
DROP FUNCTION IF EXISTS public.grant_permission_to_super_admin() CASCADE;
DROP FUNCTION IF EXISTS public.protect_system_roles() CASCADE;
DROP FUNCTION IF EXISTS public.check_role_update_permission() CASCADE;
DROP FUNCTION IF EXISTS public.write_audit_log() CASCADE;
DROP FUNCTION IF EXISTS public.set_updated_at() CASCADE;
DROP FUNCTION IF EXISTS public.match_auth_user_on_insert() CASCADE;

-- 3. 枚举
DROP TYPE IF EXISTS public.permission_status CASCADE;
DROP TYPE IF EXISTS public.role_status CASCADE;
DROP TYPE IF EXISTS public.business_user_status CASCADE;
