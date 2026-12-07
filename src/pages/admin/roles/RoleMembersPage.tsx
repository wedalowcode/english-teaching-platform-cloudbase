import { useParams, useNavigate } from "react-router";

import PageMessage from "@/components/common/PageMessage";

import { roleIdSchema } from "@/modules/roles/schema";

import RoleMembersContent from "@/pages/admin/roles/RoleMembersContent";

export default function RoleMembersPage() {
  const { id } = useParams();

  const navigate = useNavigate();

  function backToList() {
    navigate("/admin/roles");
  }

  if (!id || !roleIdSchema.safeParse(id).success) {
    return (
      <PageMessage
        message="角色不存在。"
        backText="返回角色列表"
        onBack={backToList}
      />
    );
  }

  return (
    <RoleMembersContent
      key={id}
      id={id}
    />
  );
}