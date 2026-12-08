import { useCallback, useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router";

import {
  getRolePermissionPageData,
} from "@/modules/roles/service";

import {
  usePermissions,
} from "@/contexts/PermissionContext";

import type {
  RolePermissionPageData,
} from "@/modules/roles/types";

import RolePermissionsContent from "@/modules/roles/components/RolePermissionsContent";

export default function RolePermissionsPage() {
  const { id } = useParams<{ id: string }>();

  const navigate = useNavigate();

  const { refresh } = usePermissions();

  const [data, setData] =
    useState<RolePermissionPageData | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [version, setVersion] = useState(0);

  const reload = useCallback(async () => {
    if (!id) {
      setError("角色 ID 不存在");
      setData(null);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getRolePermissionPageData(id);

      if (!result) {
        setData(null);
        setError("角色不存在");
        return;
      }

      setData(result);
      setVersion((current) => current + 1);
    } catch (err) {
      setData(null);

      setError(
        err instanceof Error
          ? err.message
          : "角色权限加载失败"
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 首次加载需要先进入 loading 状态
    void reload();
  }, [reload]);

  async function handleSaved() {
    // 保存后重新加载数据库中的真实数据
    await reload();

    // 当前用户可能修改了自己所在角色的权限
    // 同步刷新共享权限状态
    await refresh();
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        正在加载权限配置...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-destructive">
          {error || "权限配置数据不存在"}
        </p>

        <button
          className="text-sm underline"
          onClick={() => navigate("/admin/roles")}
        >
          返回角色列表
        </button>
      </div>
    );
  }

  return (
    <RolePermissionsContent
      key={version}
      data={data}
      onBack={() => navigate("/admin/roles")}
      onSaved={handleSaved}
    />
  );
}