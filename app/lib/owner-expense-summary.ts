import type { ExpenseSummary } from './owner-expenses';

export function parseExpenseSummary(value: unknown): ExpenseSummary | null {
  if (!value || typeof value !== 'object') return null;
  const { overdue, due_soon, paid_this_month, today } = value as Partial<ExpenseSummary>;
  if (typeof overdue !== 'number' || typeof due_soon !== 'number' || typeof paid_this_month !== 'number'
    || typeof today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  return { overdue, due_soon, paid_this_month, today };
}
