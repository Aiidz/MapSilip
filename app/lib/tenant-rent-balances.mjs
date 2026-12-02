export function tenantRentBalances(invoices, payments, month, today) {
  const cents = value => Math.round(Number(value) * 100);
  const verified = new Map();
  for (const payment of payments) {
    if (payment.status !== 'approved') continue;
    verified.set(payment.invoice_id, (verified.get(payment.invoice_id) ?? 0) + cents(payment.amount));
  }

  const tenants = new Map();
  for (const invoice of invoices) {
    if (month && (invoice.coverage_start.slice(0, 7) > month || invoice.coverage_end.slice(0, 7) < month)) continue;
    const tenant = tenants.get(invoice.tenant_id) ?? { currencies: new Map(), due: null, invoiceDue: null, overdue: false };
    tenants.set(invoice.tenant_id, tenant);
    const amounts = tenant.currencies.get(invoice.currency) ?? { currency: invoice.currency, paid: 0, outstanding: 0 };
    tenant.currencies.set(invoice.currency, amounts);
    const paid = verified.get(invoice.id) ?? 0;
    const outstanding = Math.max(0, cents(invoice.amount) - paid);
    amounts.paid += paid;
    amounts.outstanding += outstanding;
    if (!tenant.invoiceDue || invoice.due_on < tenant.invoiceDue) tenant.invoiceDue = invoice.due_on;
    if (outstanding && (!tenant.due || invoice.due_on < tenant.due)) tenant.due = invoice.due_on;
    if (outstanding && invoice.due_on < today) tenant.overdue = true;
  }
  return [...tenants].map(([tenantId, tenant]) => ({
    tenantId,
    status: tenant.overdue ? 'overdue' : tenant.due ? 'unpaid' : 'paid',
    due: tenant.due ?? tenant.invoiceDue,
    amounts: [...tenant.currencies.values()],
  }));
}
