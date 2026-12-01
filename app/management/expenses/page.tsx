import { executeStaffOperation } from '@/app/lib/backend/server';
import { BackendError } from '@/app/lib/backend/security';
import { parseExpenseSummary } from '@/app/lib/owner-expense-summary';
import { reportViews, type ExpenseReportView, type OwnerExpense } from '@/app/lib/owner-expenses';
import { expensePeriodRange, expensePeriods, isExpensePeriodDate, type ExpensePeriod } from '@/app/lib/expense-periods.mjs';
import { manilaToday } from '@/app/lib/room-context.mjs';
import { ExpenseWorkspace } from './ExpenseWorkspace';

type Report = { items: OwnerExpense[]; count: number; total: number; unknown: number };

export default async function ExpensesPage({ searchParams }: {
  searchParams: Promise<{ view?: string; page?: string; period?: string; date?: string; q?: string }>;
}) {
  const search = await searchParams;
  const view = typeof search.view === 'string' && Object.hasOwn(reportViews, search.view) ? search.view as ExpenseReportView : 'open';
  const page = typeof search.page === 'string' && /^[1-9]\d{0,5}$/.test(search.page) ? Number(search.page) : 1;
  const period = typeof search.period === 'string' && Object.hasOwn(expensePeriods, search.period) ? search.period as ExpensePeriod : 'all';
  const currentRange = expensePeriodRange(period, manilaToday());
  const range = isExpensePeriodDate(search.date) ? expensePeriodRange(period, search.date) : currentRange;
  const query = typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '';
  const result = await executeStaffOperation('finance.read', async client => {
    const [records, summary] = await Promise.all([
      client.rpc('mapsilip_expense_report', {
        p_view: view, p_start: range?.start ?? null, p_end: range?.end ?? null, p_search: query, p_page: page,
      }),
      client.rpc('mapsilip_expense_summary'),
    ]);
    return { report: records.error ? null : records.data as Report | null, summary: parseExpenseSummary(summary.data) };
  }).catch(error => {
    if (!(error instanceof BackendError) || error.code !== 'unavailable') throw error;
    return { report: null, summary: null };
  });

  return <ExpenseWorkspace {...result} view={view} page={page} period={period} query={query}
    range={range} isCurrentPeriod={range?.start === currentRange?.start} />;
}
