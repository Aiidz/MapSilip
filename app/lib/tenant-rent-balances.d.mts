export type RentBalanceStatus = 'overdue' | 'unpaid' | 'paid';
export function tenantRentBalances(
  invoices: Record<string, unknown>[],
  payments: Record<string, unknown>[],
  month: string,
  today: string,
): { tenantId: string; status: RentBalanceStatus; due: string | null; amounts: { currency: string; paid: number; outstanding: number }[] }[];
