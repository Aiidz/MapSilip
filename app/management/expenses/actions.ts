'use server';

import { revalidatePath } from 'next/cache';
import { executeStaffOperation } from '@/app/lib/backend/server';
import { expenseCategories, expenseCadences, isExpenseId } from '@/app/lib/owner-expenses';
import { manilaToday } from '@/app/lib/room-context.mjs';

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01') return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const isAmount = (value: string) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value);

export async function saveOwnerExpense(form: FormData): Promise<string | null> {
  const id = field(form, 'id');
  const action = field(form, 'action');
  const revision = field(form, 'version');
  const version = Number(revision);
  if (!isExpenseId(id) || !['create', 'update', 'complete', 'cancel'].includes(action) ||
    (action !== 'create' && (!/^\d+$/.test(revision) || version > 2_147_483_647))) {
    return 'This expense could not be identified. Refresh the page and try again.';
  }

  try {
    const message = await executeStaffOperation('finance.read', async client => {
      if (action === 'complete' || action === 'cancel') {
        const paidOn = field(form, 'paid_on');
        const paidAmount = field(form, 'paid_amount');
        if (action === 'complete' && (!isDate(paidOn) || paidOn > manilaToday() || !isAmount(paidAmount))) {
          return 'Enter the amount paid and a completion date on or before today. Enter 0 for a no-cost completion.';
        }
        const { error } = await client.rpc('mapsilip_close_expense', {
          p_id: id,
          p_version: version,
          p_status: action === 'complete' ? 'completed' : 'cancelled',
          p_paid_amount: action === 'complete' ? paidAmount : null,
          p_paid_on: action === 'complete' ? paidOn : null,
        });
        if (error?.code === '40001') return 'This item changed. Close the form and refresh before trying again.';
        return error ? 'The expense could not be updated. Try again.' : null;
      }

      const title = field(form, 'title');
      const due = field(form, 'due_on');
      const amount = field(form, 'amount');
      const payee = field(form, 'payee');
      const notes = field(form, 'notes');
      const category = field(form, 'category');
      const repeat = field(form, 'repeat_months');
      const fixed = field(form, 'fixed_amount') === 'on';
      if (!title || title.length > 120 || !Object.hasOwn(expenseCategories, category) ||
        !isDate(due) || (amount && !isAmount(amount)) || !Object.hasOwn(expenseCadences, repeat) ||
        (fixed && (!amount || repeat === '0')) || payee.length > 120 || notes.length > 2000) {
        return 'Check the title, due date, amount, and recurrence details.';
      }

      const values = {
        title, category, due_on: due, amount: amount || null,
        payee: payee || null, notes: notes || null, repeat_months: Number(repeat),
        repeat_day: repeat === '0' ? null : Number(due.slice(-2)), fixed_amount: fixed,
      };
      if (action === 'create') {
        const { error } = await client.from('owner_expenses').upsert({ id, ...values }, { onConflict: 'id', ignoreDuplicates: true });
        return error ? 'The expense could not be added. Try again.' : null;
      }
      const { data, error } = await client.from('owner_expenses').update(values)
        .eq('id', id).eq('version', version).eq('status', 'open').select('id').maybeSingle();
      if (error) return 'The expense could not be updated. Try again.';
      return data ? null : 'This item changed. Close the form and refresh before trying again.';
    });
    if (message) return message;
    revalidatePath('/management/expenses');
    revalidatePath('/management');
    return null;
  } catch {
    return 'Bills & Expenses could not save this change. Check your connection and access, then try again.';
  }
}
