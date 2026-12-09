export const BUSINESS_USER_STATUS = {
  PENDING: "pending",
  ACTIVE: "active",
  DISABLED: "disabled",
} as const;

export type BusinessUserStatus =
  (typeof BUSINESS_USER_STATUS)[keyof typeof BUSINESS_USER_STATUS];
