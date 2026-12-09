export type CustomerListItem = {
  id: string;
  name: string;
  phone: string;
  wechat: string | null;
  source: string | null;
  owner_user_id: string;
  owner: {
    name: string;
  } | null;
  created_at: string;
};

export type CustomerDetail = {
  id: string;
  name: string;
  phone: string;
  wechat: string | null;
  source: string | null;
};

export type CustomerFormValues = {
  name: string;
  phone: string;
  wechat: string;
  source: string;
};

export type CustomerListParams = {
  keyword: string;
  status: string;
  page: number;
  pageSize: number;
};

export type CustomerListResult = {
  items: CustomerListItem[];
  total: number;
};