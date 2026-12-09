import { rdb } from "@/lib/cloudbase";

import {
  assertRemoved,
  assertUpdated,
  buildIlikeOr,
} from "@/lib/db-utils";

import {
  customerFormSchema,
  customerIdSchema,
  customerListQuerySchema,
  customerUpdateSchema,
} from "./schema";

import type {
  CustomerDetail,
  CustomerFormValues,
  CustomerListItem,
  CustomerListParams,
  CustomerListResult,
} from "./types";

export async function getCustomerList(
  rawParams: CustomerListParams
): Promise<CustomerListResult> {
  const params =
    customerListQuerySchema.parse(rawParams);

  const db = rdb();

  const from =
    (params.page - 1) * params.pageSize;

  const to =
    from + params.pageSize - 1;

  let query = db
    .from("customers")
    .select(
      `
        id,
        name,
        phone,
        wechat,
        source,
        owner_user_id,
        created_at,
        owner:users!customers_owner_user_id_fkey (
          name
        )
      `,
      { count: "exact" }
    );

  const search = buildIlikeOr(
    params.keyword,
    ["name", "phone", "wechat"]
  );

  if (search) {
    query = query.or(search);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  return {
    items: (data ?? []) as unknown as CustomerListItem[],
    total: count ?? 0,
  };
}

export async function getCustomerById(
  id: string
): Promise<CustomerDetail | null> {
  if (!customerIdSchema.safeParse(id).success) {
    return null;
  }

  const db = rdb();

  const { data, error } = await db
    .from("customers")
    .select(
      "id, name, phone, wechat, source"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as CustomerDetail | null;
}

export async function createCustomer(
  rawData: CustomerFormValues
): Promise<void> {
  const data = customerFormSchema.parse(rawData);

  const db = rdb();

  const { data: inserted, error } = await db
    .from("customers")
    .insert({
      name: data.name,
      phone: data.phone,
      wechat: data.wechat || null,
      source: data.source || null,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  // RLS 下无权限的插入可能不报错但没有真正写入
  if (!inserted) {
    throw new Error("无权创建客户或创建失败");
  }
}

export async function updateCustomer(
  id: string,
  rawData: CustomerFormValues
): Promise<void> {
  const customerId = customerIdSchema.parse(id);

  const data = customerUpdateSchema.parse(rawData);

  const db = rdb();

  const { error } = await db
    .from("customers")
    .update({
      name: data.name,
      phone: data.phone,
      wechat: data.wechat || null,
      source: data.source || null,
    })
    .eq("id", customerId);

  if (error) {
    throw new Error(error.message);
  }

  // RLS 下没有权限的更新可能只影响 0 行
  // 因此需要读回数据，确认修改真正生效
  await assertUpdated(
    () => getCustomerById(customerId),
    (saved) =>
      saved.name === data.name &&
      saved.phone === data.phone &&
      saved.wechat === (data.wechat || null) &&
      saved.source === (data.source || null),
    "客户不存在或无权修改"
  );
}

export async function deleteCustomer(
  id: string
): Promise<void> {
  const customerId = customerIdSchema.parse(id);

  const db = rdb();

  // 删除之前先确认客户存在且当前用户可见
  const existing = await getCustomerById(customerId);

  if (!existing) {
    throw new Error("客户不存在或无权操作");
  }

  const { error } = await db
    .from("customers")
    .delete()
    .eq("id", customerId);

  if (error) {
    throw new Error(error.message);
  }

  // 删除后再读回，确认删除真正生效
  await assertRemoved(
    () => getCustomerById(customerId),
    "客户不存在或无权操作"
  );
}