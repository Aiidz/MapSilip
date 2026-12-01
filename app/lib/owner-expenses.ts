export const expenseCategories = {
  electricity: 'Electricity',
  water: 'Water',
  maintenance: 'Maintenance',
  payroll: 'Payroll',
  bir_tax: 'BIR tax',
  income_tax: 'Income tax',
  land_tax: 'Land tax',
  business_permit: 'Business permit',
  mayors_permit: 'Mayor’s permit',
  other: 'Other',
} as const;

export const expenseCadences = { 0: 'One time', 1: 'Monthly', 3: 'Quarterly', 12: 'Yearly' } as const;
export const expenseViews = { open: 'Open', completed: 'Completed', cancelled: 'Cancelled' } as const;
export const expenseDocumentKinds = { bill: 'Bill or notice', receipt: 'Receipt or proof' } as const;

export type ExpenseCategory = keyof typeof expenseCategories;
export type ExpenseView = keyof typeof expenseViews;
export type ExpenseDocumentKind = keyof typeof expenseDocumentKinds;
export type OwnerExpense = {
  id: string;
  title: string;
  category: ExpenseCategory;
  payee: string | null;
  notes: string | null;
  due_on: string;
  amount: number | null;
  status: ExpenseView;
  paid_amount: number | null;
  paid_on: string | null;
  repeat_months: keyof typeof expenseCadences;
  fixed_amount: boolean;
  version: number;
};

export type ExpenseSummary = { overdue: number; due_soon: number; paid_this_month: number; today: string };

export const expenseBucket = 'mapsilip_expense_documents';
export const isExpenseId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const calendarDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });

export function formatExpenseDate(value: string) {
  return calendarDate.format(new Date(value + 'T00:00:00Z'));
}

export const reportViews = { open: 'All open', upcoming: 'Upcoming', overdue: 'Overdue', completed: 'Paid', cancelled: 'Cancelled' } as const;
export type ExpenseReportView = keyof typeof reportViews;
