export type ExpensePeriod = 'all' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type ExpensePeriodRange = { start: string; end: string; previous: string; lastDay: string };
export const expensePeriods: Record<ExpensePeriod, string>;
export function isExpensePeriodDate(value: unknown): value is string;
export function expensePeriodRange(period: ExpensePeriod, anchor: string): ExpensePeriodRange | null;
