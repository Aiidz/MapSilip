'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDateInput } from '@/app/components/CalendarDateInput';
import { ResponsiveOverlay } from '@/app/components/ResponsiveOverlay';
import { FilterDropdown } from '@/app/components/FilterDropdown';
import { Icon, type IconName } from '@/app/components/Icon';
import { expensePeriods, isExpensePeriodDate, type ExpensePeriod, type ExpensePeriodRange } from '@/app/lib/expense-periods.mjs';
import {
  expenseCadences, expenseCategories, expenseDocumentKinds, reportViews, formatExpenseDate, peso,
  type ExpenseDocumentKind, type ExpenseSummary, type ExpenseReportView, type OwnerExpense,
} from '@/app/lib/owner-expenses';
import { saveOwnerExpense } from './actions';
import styles from './expenses.module.css';

type Editor =
  | { mode: 'create'; id: string }
  | { mode: 'edit' | 'complete' | 'cancel'; bill: OwnerExpense }
  | { mode: 'documents'; bill: OwnerExpense };

const categoryOptions = Object.entries(expenseCategories).map(([value, label]) => ({ value, label }));
const repeatOptions = Object.entries(expenseCadences).map(([value, label]) => ({ value, label }));

function EditorForm({ editor, today, onClose, onSaved }: {
  editor: Exclude<Editor, { mode: 'documents' }>; today: string; onClose: () => void; onSaved: (message: string) => void;
}) {
  const bill = 'bill' in editor ? editor.bill : undefined;
  const edit = editor.mode === 'create' || editor.mode === 'edit';
  const [category, setCategory] = useState<string>(bill?.category ?? 'electricity');
  const [repeat, setRepeat] = useState(String(bill?.repeat_months ?? 0));
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');
  const title = editor.mode === 'create' ? 'Add expense' : editor.mode === 'edit' ? 'Edit expense'
    : editor.mode === 'complete' ? 'Record completion' : 'Cancel expense';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    form.set('id', bill?.id ?? (editor.mode === 'create' ? editor.id : ''));
    form.set('version', String(bill?.version ?? 0));
    form.set('action', editor.mode === 'edit' ? 'update' : editor.mode);
    setBusy(true);
    setError('');
    try {
      const failure = await saveOwnerExpense(form);
      if (failure) setError(failure);
      else {
        setFinished(true);
        onSaved(editor.mode === 'complete' && bill?.repeat_months
          ? 'Completion recorded. The next expense is ready for review.'
          : editor.mode === 'cancel' ? 'Expense cancelled.' : 'Expense saved.');
      }
    } catch { setError('The change could not be saved. Try again.'); }
    finally { setBusy(false); }
  }

  return <ResponsiveOverlay open={!finished} title={title} onClose={onClose} dismissible={!busy}>
    <form onSubmit={submit} className={styles.form}>
      <fieldset disabled={busy} className={styles.fields}>
        {edit ? <>
          <label className={styles.full}>Expense name<input name="title" required maxLength={120} defaultValue={bill?.title} placeholder="e.g. Building electricity" /></label>
          <div className={styles.selectField}>
            <span>Category</span>
            <input type="hidden" name="category" value={category} />
            <FilterDropdown label="Category" icon="filter" value={category} options={categoryOptions} onChange={setCategory} />
          </div>
          <label>Payee<input name="payee" maxLength={120} defaultValue={bill?.payee ?? ''} /></label>
          <label>Due date<CalendarDateInput name="due_on" defaultValue={bill?.due_on ?? today} min="2000-01-01" required /></label>
          <label>Amount due (PHP)<input name="amount" type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" defaultValue={bill?.amount ?? ''} placeholder="Leave blank if unknown" /></label>
          <div className={styles.selectField}>
            <span>Repeat</span>
            <input type="hidden" name="repeat_months" value={repeat} />
            <FilterDropdown label="Repeat" icon="calendar" value={repeat} options={repeatOptions} onChange={setRepeat} />
          </div>
          {repeat !== '0' && <label className={styles.checkbox}><input type="checkbox" name="fixed_amount" defaultChecked={bill?.fixed_amount} />Carry this amount to the next bill</label>}
          {repeat !== '0' && <p className={styles.full}>Recording completion creates the next bill using this schedule.</p>}
          <label className={styles.full}>Notes<textarea name="notes" rows={3} maxLength={2000} defaultValue={bill?.notes ?? ''} /></label>
        </> : <>
          <p className={styles.full}><strong>{bill?.title}</strong></p>
          {editor.mode === 'complete' ? <>
            <label>Amount paid (PHP)<input name="paid_amount" type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" required defaultValue={bill?.amount ?? ''} /></label>
            <label>Date completed<CalendarDateInput name="paid_on" defaultValue={today} max={today} min="2000-01-01" required /></label>
            <p className={styles.full}>Enter ₱0 for a no-cost completion.</p>
          </> : <p className={styles.full}>This moves the item to Cancelled and ends its recurring schedule.</p>}
        </>}
      </fieldset>
      {error && <p className="dashboard-data-error" role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Back</button>
        <button className="button button--primary" disabled={busy}>{busy ? 'Saving…' : title === 'Edit expense' ? 'Save changes' : title}</button>
      </div>
    </form>
  </ResponsiveOverlay>;
}

function ExpenseDocuments({ bill, onClose }: { bill: OwnerExpense; onClose: () => void }) {
  const url = `/api/expenses/documents?id=${encodeURIComponent(bill.id)}`;
  const [kinds, setKinds] = useState<ExpenseDocumentKind[] | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setKinds(data);
      } catch { if (!controller.signal.aborted) setError('Documents could not be loaded.'); }
    }
    void load();
    return () => controller.abort();
  }, [url, revision]);

  async function upload(event: FormEvent<HTMLFormElement>, kind: ExpenseDocumentKind) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    form.set('id', bill.id);
    form.set('kind', kind);
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/expenses/documents', { method: 'POST', body: form });
      if (!response.ok) throw new Error();
      setKinds(previous => Array.from(new Set([...(previous ?? []), kind])));
      formElement.reset();
    } catch { setError('The file could not be uploaded. Choose a valid PDF, JPEG, or PNG up to 2 MB.'); }
    finally { setBusy(false); }
  }

  return <ResponsiveOverlay open title="Expense documents" onClose={onClose} dismissible={!busy}>
    <p><strong>{bill.title}</strong></p>
    {error && <p role="alert" className="dashboard-data-error">{error} {!kinds && <button type="button" onClick={() => { setError(''); setRevision(value => value + 1); }}>Retry</button>}</p>}
    {!kinds && !error && <p role="status">Loading documents…</p>}
    {kinds && <div className={styles.documents}>
      {(Object.entries(expenseDocumentKinds) as [ExpenseDocumentKind, string][]).map(([kind, label]) =>
        <form key={kind} className={styles.document} onSubmit={event => void upload(event, kind)}>
          <label>{label}<input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required disabled={busy} /></label>
          <div className={styles.actions}>
            {kinds.includes(kind) && <a className="button button--secondary" href={`${url}&kind=${kind}`}>Download {kind}</a>}
            <button className="button button--primary" disabled={busy}>{kinds.includes(kind) ? 'Replace file' : 'Upload file'}</button>
          </div>
        </form>)}
      <p>PDF, JPEG, or PNG up to 2 MB per file.</p>
    </div>}
  </ResponsiveOverlay>;
}

const reportLabels: Record<ExpenseReportView, string> = {
  open: 'Outstanding expenses', upcoming: 'Upcoming expenses', overdue: 'Overdue expenses',
  completed: 'Paid expenses', cancelled: 'Cancelled expenses',
};

const categoryIcons: Record<OwnerExpense['category'], IconName> = {
  electricity: 'building', water: 'home', maintenance: 'wrench', payroll: 'users', bir_tax: 'receipt',
  income_tax: 'receipt', land_tax: 'building', business_permit: 'shield', mayors_permit: 'shield', other: 'wallet',
};

function reportPeriodLabel(period: ExpensePeriod, range: ExpensePeriodRange | null) {
  if (!range) return 'All time';
  const year = range.start.slice(0, 4);
  if (period === 'yearly') return year;
  if (period === 'quarterly') return `Q${Math.ceil(Number(range.start.slice(5, 7)) / 3)} · ${year}`;
  if (period === 'monthly') return new Intl.DateTimeFormat('en-PH', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(range.start));
  return `${formatExpenseDate(range.start)} – ${formatExpenseDate(range.lastDay)}`;
}

function expenseUrl(view: ExpenseReportView, period: ExpensePeriod, date: string | undefined, query: string, page = 1) {
  const params = new URLSearchParams();
  if (view !== 'open') params.set('view', view);
  if (period !== 'all') {
    params.set('period', period);
    if (date) params.set('date', date);
  }
  if (query) params.set('q', query);
  if (page > 1) params.set('page', String(page));
  return params.size ? `/management/expenses?${params}` : '/management/expenses';
}

function ExpenseRow({ bill, today, edit }: {
  bill: OwnerExpense; today: string; edit: (mode: 'edit' | 'complete' | 'cancel' | 'documents') => void;
}) {
  const amount = bill.status === 'completed' ? bill.paid_amount : bill.amount;
  const days = (Date.parse(bill.due_on) - Date.parse(today)) / 86400000;
  let status = 'Scheduled';
  if (bill.status === 'completed') status = 'Paid';
  else if (bill.status === 'cancelled') status = 'Cancelled';
  else if (days < 0) status = `${-days} ${days === -1 ? 'day' : 'days'} overdue`;
  else if (days === 0) status = 'Due today';
  return <li><details className={styles.record}>
    <summary>
      <span className={styles.iconTile}><Icon name={categoryIcons[bill.category]} /></span>
      <span className={styles.identity}><strong>{bill.title}</strong><small>{expenseCategories[bill.category]} · {expenseCadences[bill.repeat_months]}</small></span>
      <span className={styles.amount}><strong>{amount === null ? 'Amount pending' : peso.format(amount)}</strong>
        <small data-tone={bill.status === 'open' && days < 0 ? 'late' : bill.status}>{status}</small></span>
      <Icon name="chevron" className={styles.disclosure} />
    </summary>
    <div className={styles.expanded}>
      {bill.payee && <p>Payee · {bill.payee}</p>}
      {bill.paid_on && <p>Due {formatExpenseDate(bill.due_on)}</p>}
      {bill.notes && <p>{bill.notes}</p>}
      <div className={styles.recordActions}>
        <button type="button" onClick={() => edit('documents')}>Documents</button>
        {bill.status === 'open' && <>
          <button type="button" onClick={() => edit('edit')}>Edit</button>
          <button type="button" onClick={() => edit('cancel')}>Cancel</button>
          <button type="button" onClick={() => edit('complete')}>Record completion</button>
        </>}
      </div>
    </div>
  </details></li>;
}

export function ExpenseWorkspace({ report, summary, view, page, period, range, isCurrentPeriod, query }: {
  report: { items: OwnerExpense[]; count: number; total: number; unknown: number } | null;
  summary: ExpenseSummary | null; view: ExpenseReportView; page: number; period: ExpensePeriod;
  range: ExpensePeriodRange | null; isCurrentPeriod: boolean; query: string;
}) {
  const router = useRouter();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [status, setStatus] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const close = () => setEditor(null);
  const date = isCurrentPeriod ? undefined : range?.start;
  const periodLabel = reportPeriodLabel(period, range);
  const pages = Math.max(1, Math.ceil((report?.count ?? 0) / 20));
  const groups = new Map<string, OwnerExpense[]>();
  for (const bill of report?.items ?? []) {
    const key = bill.paid_on ?? bill.due_on;
    const existing = groups.get(key);
    if (existing) existing.push(bill);
    else groups.set(key, [bill]);
  }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    router.push(expenseUrl(view, period, date, value), { scroll: false });
  }

  return <div className="finance-workspace">
    <header className={styles.heading}>
      <Link className="finance-back" href="/management"><Icon name="chevron" /> Dashboard</Link>
      <h1>Bills &amp; Expenses</h1>
      <button type="button" className={styles.add} disabled={!summary}
        onClick={() => { setStatus(''); setEditor({ mode: 'create', id: crypto.randomUUID() }); }}><span aria-hidden="true">+</span> Add expense</button>
    </header>
    {status && <p role="status" className={styles.feedback}>{status}</p>}
    <section className="finance-statement" aria-label="Expense report">
      <div className="finance-statement__main">
        <div className={styles.periodNavigation}>
          {range && isExpensePeriodDate(range.previous) && <Link aria-label="Previous period" href={expenseUrl(view, period, range.previous, query)} scroll={false}><Icon name="chevron" className={styles.previous} /></Link>}
          <span>{periodLabel}</span>
          {range && isExpensePeriodDate(range.end) && <Link aria-label="Next period" href={expenseUrl(view, period, range.end, query)} scroll={false}><Icon name="chevron" /></Link>}
        </div>
        <h2>{report ? (report.count > 0 && report.unknown === report.count ? 'Pending amount' : peso.format(report.total)) : '—'}</h2>
        <p>{reportLabels[view]}</p>
        {report && report.unknown > 0 && <small>{report.unknown} {report.unknown === 1 ? 'bill awaits' : 'bills await'} an amount</small>}
        <nav className={styles.periods} aria-label="Expense period">
          {(Object.entries(expensePeriods) as [ExpensePeriod, string][]).map(([key, label]) =>
            <Link key={key} href={expenseUrl(view, key, key === period ? date : undefined, query)}
              scroll={false} aria-current={period === key ? 'page' : undefined}>{label}</Link>)}
        </nav>
        {range && !isCurrentPeriod && <Link className={styles.current} href={expenseUrl(view, period, undefined, query)} scroll={false}>Current period</Link>}
      </div>
      {summary && <dl className="finance-statement__figures" aria-label="Current account overview">
        <div><dt>Overdue now</dt><dd>{summary.overdue}</dd></div>
        <div><dt>Due in 14 days</dt><dd>{summary.due_soon}</dd></div>
        <div><dt>Paid this month</dt><dd>{peso.format(summary.paid_this_month)}</dd></div>
      </dl>}
    </section>
    <section className="finance-ledger" aria-labelledby="expense-records-heading">
      <div className="finance-ledger__header">
        <h2 id="expense-records-heading">Expense ledger</h2>
        {report && <span>{report.count} {report.count === 1 ? 'record' : 'records'}</span>}
        <button className="finance-search-toggle" aria-expanded={searchOpen || !!query} aria-label="Search expenses" type="button" onClick={() => {
          if (query) router.push(expenseUrl(view, period, date, ''), { scroll: false });
          setSearchOpen(!(searchOpen || query));
        }}><Icon name="search" /></button>
      </div>
      <div className={styles.tools}>
        <nav className={styles.views} aria-label="Expense status">
          {(Object.entries(reportViews) as [ExpenseReportView, string][]).map(([key, label]) =>
            <Link key={key} href={expenseUrl(key, period, date, query)} scroll={false}
              aria-current={view === key ? 'page' : undefined}>{label}</Link>)}
        </nav>

      </div>
      {(searchOpen || query) && <form role="search" className={styles.search} onSubmit={submitSearch}>
        <input key={query} name="q" type="search" aria-label="Expense name" defaultValue={query} maxLength={120} placeholder="Search by expense name" />
        <button type="submit">Search</button>
      </form>}
      {!report || !summary ? <p role="alert" className="dashboard-data-error">Expense records could not be loaded. <button type="button" onClick={() => router.refresh()}>Retry</button></p>
        : groups.size ? Array.from(groups, ([day, bills]) => <section className={styles.group} key={day}>
          <h3><time dateTime={day}>{formatExpenseDate(day)}</time></h3>
          <ul>{bills.map(bill => <ExpenseRow key={bill.id} bill={bill} today={summary.today} edit={mode => { setStatus(''); setEditor({ mode, bill }); }} />)}</ul>
        </section>) : <div className={styles.empty}>
          <Icon name="receipt" /><strong>{query ? 'No matching expenses' : 'No expenses in this view'}</strong>
          <p>{query ? 'Try another expense name.' : 'Bills that match this period and status appear here.'}</p>
        </div>}
      {report && (pages > 1 || page > 1) && <nav className={styles.actions} aria-label="Expense pages">
        {page > 1 && <Link className="button button--secondary" href={expenseUrl(view, period, date, query, page - 1)} scroll={false}>Previous</Link>}
        <span>Page {page} of {pages}</span>
        {page < pages && <Link className="button button--secondary" href={expenseUrl(view, period, date, query, page + 1)} scroll={false}>Next</Link>}
      </nav>}
    </section>
    {editor?.mode === 'documents' ? <ExpenseDocuments key={editor.bill.id} bill={editor.bill} onClose={close} />
      : editor && summary && <EditorForm key={editor.mode === 'create' ? editor.id : `${editor.mode}:${editor.bill.id}:${editor.bill.version}`}
        editor={editor} today={summary.today} onClose={close} onSaved={setStatus} />}
  </div>;
}
