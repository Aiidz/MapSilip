'use client';

import { useAccountRevision } from './useAccountRevision';
import { PaymentProofViewer } from './PaymentProofViewer';
import { ProfilePhoto } from './ProfilePhoto';
import { CloseIcon } from "./CloseIcon";

import { DataSkeleton } from './DataSkeleton';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createLatestRequest, fetchOperationRows } from '../lib/workspace-loading';
import { Icon } from './Icon';
import { FilterDropdown } from './FilterDropdown';
import { ResponsiveOverlay } from './ResponsiveOverlay';
import { MobileDetailSurface } from './MobileDetailSurface';
import Link from 'next/link';
import { TenantRentBalances, tenantRecordLink } from './TenantRentBalances';

type Row = Record<string,unknown>;
const show = (value: unknown) => value == null || value === '' ? '—' : String(value);

const initials = (name: string) => name.split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase();
const statusFilters = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'For Review' },
  { value: 'approved', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
];
const submissionDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const pesoAmount = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const decimalAmount = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const billingMonth = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const billingDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });
const isMultiPeriod = (row: Row) => Boolean(row.batch_id) && Number(row.batch_total) > Number(row.amount);

const statusLabel = (status: unknown) => status === 'pending' ? 'For Review' : status === 'approved' ? 'Verified' : 'Rejected';
export function ManagementPaymentsWorkspace({ initialSearch = '' }: { initialSearch?: string }) {
  const revision = useAccountRevision();
  const [rows,setRows] = useState<Row[]>([]);
  const [count,setCount] = useState(0);
  const [page,setPage] = useState(1);
  const [search,setSearch] = useState(initialSearch);
  const [status,setStatus] = useState('');
  const [month,setMonth] = useState('');
  const [summary,setSummary] = useState<Row | null>(null);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [summaryPeriod, setSummaryPeriod] = useState<{ month: string; direction: 'older' | 'newer' } | null>(null);
  const summaryMonth = summaryPeriod?.month ?? currentMonth;
  const [reviewed, setReviewed] = useState<{ month: string; rows?: Row[] }>();
  const [selected,setSelected] = useState<Row | null>(null);
  const [coverage, setCoverage] = useState<{ batch: string; rows?: Row[] }>();
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');
  const [tenants,setTenants] = useState<Row[]>([]);
  const [rooms,setRooms] = useState<Row[]>([]);
  const [assignments,setAssignments] = useState<Row[]>([]);
  const [invoices,setInvoices] = useState<Row[]>([]);
  const [balanceView, setBalanceView] = useState<'current' | 'overdue' | null>(null);
  const showBalances = balanceView !== null;
  const [directoryState, setDirectoryState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [refresh, setRefresh] = useState(0);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [loading,setLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(Boolean(initialSearch));
  const requests = useRef(createLatestRequest());
  const load = useCallback(async () => {
    const request = requests.current.start();
    setLoading(true);
    try {
      const query = new URLSearchParams({ resource:'payments',submissions:'1',page:String(page),search,status,month });
      const result = await fetch(`/api/operations?${query}`, { signal: request.signal });
      if (!result.ok) throw new Error();
      const list = await result.json();
      if (!request.isCurrent()) return;
      setRows(list.rows);
      setSelected(current => current ? list.rows.find((row: Row) => row.id === current.id) ?? null : null);
      setCount(list.count); setMessage('');
    } catch { if (!request.isCurrent()) return; setMessage('Payment records could not be loaded.'); }
    finally { if (request.isCurrent()) setLoading(false); }
  },[page,search,status,month]);
  useEffect(() => { const activeRequests = requests.current; const timer = window.setTimeout(() => void load(),150); return () => { window.clearTimeout(timer); activeRequests.cancel(); }; },[load, revision]);
  const summaryRequests = useRef(createLatestRequest());
  const loadSummary = useCallback(async () => {
    const request = summaryRequests.current.start();
    try {
      const response = await fetch('/api/dashboard', { signal: request.signal });
      if (!response.ok) throw new Error();
      const metrics = await response.json();
      if (request.isCurrent()) setSummary(metrics);
    } catch { if (request.isCurrent()) setMessage('Payment summary could not be loaded. Refresh to retry.'); }
  }, []);
  useEffect(() => {
    const activeRequests = summaryRequests.current;
    void loadSummary();
    return () => activeRequests.cancel();
  }, [loadSummary, revision]);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(['tenants','rooms','assignments','invoices'].map(resource => fetchOperationRows(resource, controller.signal)))
      .then(([people,roomList,assignmentList,invoiceList]) => {
        if (controller.signal.aborted) return;
        setTenants(people);setRooms(roomList);setAssignments(assignmentList);setInvoices(invoiceList);
        setDirectoryState('ready');
      }).catch(() => { if (!controller.signal.aborted) setDirectoryState('failed'); });
    return () => controller.abort();
  },[revision, refresh]);
  useEffect(() => {
    if (summaryMonth === currentMonth) return;
    const controller = new AbortController();
    fetchOperationRows('payments', controller.signal, { status: 'approved', reviewedMonth: summaryMonth })
      .then(rows => { if (!controller.signal.aborted) setReviewed({ month: summaryMonth, rows }); })
      .catch(() => { if (!controller.signal.aborted) setReviewed({ month: summaryMonth }); });
    return () => controller.abort();
  }, [summaryMonth, currentMonth, revision, refresh]);
  const selectedBatch = selected && isMultiPeriod(selected) ? String(selected.batch_id) : '';
  useEffect(() => {
    if (!selectedBatch) return;
    const controller = new AbortController();
    fetch(`/api/operations?resource=payments&recordId=${encodeURIComponent(selectedBatch)}&pageSize=100`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setCoverage({ batch: selectedBatch, rows: result.rows });
      })
      .catch(() => { if (!controller.signal.aborted) setCoverage({ batch: selectedBatch }); });
    return () => controller.abort();
  }, [selectedBatch, revision]);

  async function exportPayments() {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try {
      const [tenants, rooms, invoices, payments] = await Promise.all(
        ['tenants', 'rooms', 'invoices', 'payments'].map(resource => fetchOperationRows(resource)),
      );
      const { rentCollectionReport } = await import('../lib/storage/rent-report');
      const now = new Date();
      const workbook = rentCollectionReport({ tenants, rooms, invoices, payments, month, search, status, now });
      const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `MapSilip_Rent_Collection_Report_${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila' }).format(now)}.xlsx`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'The payment report could not be downloaded.');
    } finally {
      setExporting(false);
    }
  }
  const overview = summary?.payment_overview as { paid:number;pending:number;overdue:number;verified_this_month:{ currency:string;amount:number }[] } | undefined;
  const historical = summaryMonth !== currentMonth;
  const historicalTotals = new Map<string, number>();
  if (historical && reviewed?.month === summaryMonth && reviewed.rows && directoryState === 'ready') {
    const currencies = new Map(invoices.map(invoice => [invoice.id, String(invoice.currency)]));
    for (const payment of reviewed.rows) {
      const currency = currencies.get(payment.invoice_id);
      if (currency) historicalTotals.set(currency, (historicalTotals.get(currency) ?? 0) + Math.round(Number(payment.amount) * 100));
    }
  }
  const monthly = historical
    ? Array.from(historicalTotals, ([currency, cents]) => ({ currency, amount: cents / 100 })).sort((a, b) => a.currency.localeCompare(b.currency))
    : overview?.verified_this_month ?? [];
  const monthlyReady = historical
    ? reviewed?.month === summaryMonth && Boolean(reviewed.rows) && directoryState === 'ready'
    : Boolean(overview);
  const monthlyTotals = monthly.length ? monthly.map(({ currency, amount }) =>
    currency === 'PHP' ? pesoAmount.format(amount) : `${currency} ${decimalAmount.format(amount)}`) : [monthlyReady ? pesoAmount.format(0) : '—'];
  const totalInvoices = Number(overview?.paid || 0)+Number(overview?.pending || 0)+Number(overview?.overdue || 0);
  const rate = totalInvoices ? `${Math.round(100*Number(overview?.paid || 0)/totalInvoices)}%` : '—';
  const tenantName = (id: unknown) => show(tenants.find(row => row.user_id === id)?.display_name);
  const roomName = (id: unknown) => {
    const current = assignments.find(row => row.tenant_id === id && !row.ended_on);
    return current ? show(rooms.find(room => room.id === current.room_id)?.room_number) : '—';
  };
  const invoiceCurrency = (id: unknown) => show(invoices.find(row => row.id === id)?.currency);
  const paymentAmount = (amount: unknown, invoiceId: unknown) => {
    const currency = invoiceCurrency(invoiceId);
    if (amount == null || !Number.isFinite(Number(amount))) return '—';
    if (currency === 'PHP') return pesoAmount.format(Number(amount));
    return [decimalAmount.format(Number(amount)), currency === '—' ? '' : currency].filter(Boolean).join(' ');
  };
  const billingPeriod = (id: unknown, detailed = false) => {
    const invoice = invoices.find(row => row.id === id);
    if (!invoice?.coverage_start) return 'Billing period unavailable';
    const start = String(invoice.coverage_start);
    const end = String(invoice.coverage_end || start);
    if (detailed || start.slice(0, 7) !== end.slice(0, 7)) {
      return billingDate.formatRange(new Date(start), new Date(end));
    }
    return billingMonth.format(new Date(start));
  };
  const submissionPeriod = (row: Row) => {
    if (!isMultiPeriod(row)) return billingPeriod(row.invoice_id);
    const ids = Array.isArray(row.batch_invoice_ids) ? row.batch_invoice_ids : [];
    const covered = ids.map(id => invoices.find(invoice => invoice.id === id));
    if (covered.length < 2 || covered.some(invoice => !invoice?.coverage_start || !invoice.coverage_end)) return 'Billing period unavailable';
    const starts = covered.map(invoice => String(invoice!.coverage_start)).sort();
    const ends = covered.map(invoice => String(invoice!.coverage_end)).sort();
    const start = new Date(`${starts[0]}T00:00:00Z`);
    const end = new Date(`${ends[ends.length - 1]}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return 'Billing period unavailable';
    return billingDate.formatRange(start, end);
  };
  async function mutate(action: string, data: Record<string,unknown>) {
    const response = await fetch('/api/operations',{ method:'POST',headers:{ 'Content-Type':'application/json' },body:JSON.stringify({ action,data }) });
    if (!response.ok) throw new Error('The change could not be saved. Check the details and try again.');
  }
  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected || busy) return;
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const decision = submitter instanceof HTMLButtonElement && submitter.value ? submitter.value : form.get('status');
    if (selected.method === 'cash' && decision === 'approved' && form.get('cash_received') !== 'on') { setMessage('Confirm the admin received the cash before approval.'); return; }
    if (selected.method === 'gcash' && decision === 'approved' && form.get('gcash_received') !== 'on') { setMessage('Verify the transaction in the merchant account before approval.'); return; }
    setBusy(true);
    try { await mutate('payment.review',{ id:selected.id,status:decision,note:form.get('note'),cash_received:form.get('cash_received') === 'on',gcash_received:form.get('gcash_received') === 'on' });
      setRejecting(false); setRejectError(''); setSelected(null); setMessage('Payment review saved.'); setRefresh(value => value + 1); await Promise.all([load(), loadSummary()]); }
    catch (error) { const text = error instanceof Error ? error.message : 'Review failed.'; if (decision === 'rejected') setRejectError(text); else setMessage(text); }
    finally { setBusy(false); }
  }
  const monthOptions = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(`${currentMonth}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - index);
    return { value: date.toISOString().slice(0, 7), label: billingMonth.format(date) };
  });
  const summaryIndex = monthOptions.findIndex(option => option.value === summaryMonth);
  function moveSummaryMonth(offset: 1 | -1) {
    const option = monthOptions[summaryIndex + offset];
    if (option) setSummaryPeriod({ month: option.value, direction: offset === 1 ? 'older' : 'newer' });
  }

  return <div className="management-payments finance-workspace">
    <header className="payment-record-header">
      <Link className="finance-back" href="/management"><Icon name="chevron" />Dashboard</Link>
      <h1>Payment Records</h1>
      <div className="payment-header-actions">
        <Link className="button button--secondary" href="/management/rooms?view=map#room-map-panel"><Icon name="map" />Building Map</Link>
        <button className="button button--primary" type="button" disabled={exporting} onClick={() => void exportPayments()}><Icon name="download" />{exporting ? 'Preparing report…' : 'Export Report'}</button>
      </div>
      {exportError && <p role="alert">{exportError}</p>}
    </header>
    <section className="finance-statement" aria-label="Payment summary">
      <div className="finance-statement__main">
        <div className="payment-summary-month" role="group" aria-label="Verification month">
          <button className="payment-summary-month__arrow" type="button" aria-label="Previous month"
            disabled={summaryIndex >= monthOptions.length - 1} onClick={() => moveSummaryMonth(1)}><Icon name="chevron" /></button>
          <div aria-live="polite">
            <small key={summaryMonth} data-direction={summaryPeriod?.direction}>{monthOptions[summaryIndex]?.label}</small>
          </div>
          <button className="payment-summary-month__arrow" type="button" aria-label="Next month"
            disabled={summaryIndex <= 0} onClick={() => moveSummaryMonth(-1)}><Icon name="chevron" /></button>
        </div>
        <div className="payment-summary-month-total" aria-live="polite">
          <h2 key={summaryMonth} data-direction={summaryPeriod?.direction}>{monthlyTotals.map((total, index) => <span className="payment-statement-total" key={index}>{total}</span>)}</h2>
        </div>
        <p>Verified payments</p>
        {historical && (directoryState === 'failed' || (reviewed?.month === summaryMonth && !reviewed.rows)) &&
          <small role="status">Verified payments could not be loaded for this month.</small>}
      </div>
      <dl className="finance-statement__figures">
        <div><dt>Collection rate</dt><dd>{rate}</dd></div>
        <div><dt>For verification</dt><dd>{summary ? show(summary.pending_payments) : '—'}</dd></div>
        <div><dt><button className="payment-overdue-link" type="button" onClick={() => { setBalanceView('overdue'); setSelected(null); }}>
          Overdue invoices <Icon name="chevron" />
        </button></dt><dd>{overview ? overview.overdue : '—'}</dd></div>
      </dl>
    </section>
    {message && <p role="status">{message} <button type="button" onClick={() => void Promise.all([load(), loadSummary()])}>Refresh</button></p>}
    {directoryState === 'failed' && <p role="alert">Invoice and tenant details could not be loaded. <button type="button" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
    <div className="room-tabs payment-view-switch" role="group" aria-label="Payment record views">
      <button type="button" className={!showBalances ? 'is-active' : ''} aria-pressed={!showBalances}
        onClick={() => setBalanceView(null)}><Icon name="receipt" />Payment Ledger</button>
      <button type="button" className={showBalances ? 'is-active' : ''} aria-pressed={showBalances}
        onClick={() => { if (!showBalances) { setBalanceView('current'); setSelected(null); } }}><Icon name="users" />Tenant Balances</button>
    </div>
    {showBalances ? <TenantRentBalances key={balanceView} showOverdue={balanceView === 'overdue'} invoices={invoices} tenants={tenants} rooms={rooms} assignments={assignments}
      revision={revision + refresh} directoryState={directoryState} /> : <div className={`payment-board${selected ? ' payment-board--details-open' : ''}`}>
      <section className="payment-list-column finance-ledger" aria-labelledby="payment-ledger-title">
        <div className="finance-ledger__header">
          <h2 id="payment-ledger-title">Payment ledger</h2>
          {!loading && <span>{count} {count === 1 ? 'record' : 'records'}</span>}
          <button className="finance-search-toggle" type="button" aria-expanded={searchOpen}
            aria-label={searchOpen ? (search ? 'Close and clear payment search' : 'Close payment search') : 'Search payments'}
            onClick={() => {
              if (searchOpen && search) { setSearch(''); setPage(1); }
              setSearchOpen(!searchOpen);
            }}>{searchOpen ? <CloseIcon /> : <Icon name="search" />}</button>
        </div>
        {searchOpen && <label className="payment-filter payment-filter--search"><Icon name="search" />
          <input aria-label="Search payment reference or tenant name" type="search" placeholder="Search reference or tenant name" value={search}
            onChange={event => { setSearch(event.target.value); setPage(1); }} />
        </label>}
        <div className="payment-filters">
          <div className="payment-status-filters" role="group" aria-label="Payment status">
            {statusFilters.map(({ value, label }) => <button type="button" key={value} aria-pressed={status === value}
              onClick={() => { setStatus(value); setPage(1); }}>{label}</button>)}
          </div>
          <FilterDropdown label="Submission month" icon="calendar" value={month} onChange={value => { setMonth(value); setPage(1); }} options={[{ value: '', label: 'All Months' }, ...monthOptions]} />
        </div>
      <section className="payment-table-panel" aria-label="Payment submissions"><div className="payment-table-scroll"><table className="payment-table">{(loading || rows.length > 0) && <thead><tr><th scope="col">Tenant / Room</th><th scope="col">Amount</th><th scope="col">Submitted</th><th scope="col">Status</th></tr></thead>}
        <tbody>{loading && !rows.length ? <tr><td colSpan={4}><DataSkeleton label="Loading payment records" variant="table" /></td></tr> : rows.length ? rows.map(row => <tr key={String(row.id)} onClick={() => { setSelected(row); }} className={selected?.id === row.id ? 'is-selected' : ''}>
          <td><button type="button" className="payment-row-select" onClick={() => { setSelected(row); }}><ProfilePhoto key={String(row.tenant_id)} className="payment-tenant-avatar" userId={String(row.tenant_id)} fallback={initials(tenantName(row.tenant_id))} /><span><strong>{tenantName(row.tenant_id)}</strong><small>Room {roomName(row.tenant_id)}</small></span></button></td>
          <td><strong className="payment-ledger-amount">{paymentAmount(isMultiPeriod(row) ? row.batch_total : row.amount, row.invoice_id)}</strong><small className="payment-submitted-time">{submissionPeriod(row)}</small></td><td>{row.created_at ? submissionDate.format(new Date(String(row.created_at))) : '—'}<small className="payment-submitted-time">{new Date(String(row.created_at)).toLocaleTimeString(undefined,{ hour:'numeric',minute:'2-digit' })}</small></td><td><span className={`payment-status payment-status--${row.status}`}>{row.status === 'pending' ? 'For Review' : row.status === 'approved' ? 'Verified' : 'Rejected'}</span></td>
        </tr>) : <tr><td colSpan={4}><div className="payment-empty"><span className="payment-empty__icon"><Icon name="fileSearch" /></span><strong>No payment submissions to display</strong><p>{search || status || month ? 'Try another search or change the filters.' : 'Payment records will appear here when available.'}</p></div></td></tr>}</tbody>
      </table></div>{count > 25 && <div className="operational-pagination"><button type="button" disabled={page===1} onClick={() => setPage(page-1)}>Previous</button><span>{page} / {Math.ceil(count/25)}</span><button type="button" disabled={page*25>=count} onClick={() => setPage(page+1)}>Next</button></div>}</section>
      </section>
    <MobileDetailSurface open={Boolean(selected)} onClose={() => setSelected(null)} title="Payment Details">
    {selected && <section className="payment-details-panel payment-details-panel--selected" aria-labelledby="payment-details-title"><header className="detail-header payment-details-heading"><h2 id="payment-details-title">Payment Details</h2>{selected && <button className="detail-header__close" type="button" aria-label="Close payment details" onClick={() => setSelected(null)}><CloseIcon /></button>}</header>
      <div className="payment-selected-details tenant-payment-details__body">

        <div className="payment-detail-identity"><ProfilePhoto key={String(selected.tenant_id)} className="payment-tenant-avatar" userId={String(selected.tenant_id)} fallback={initials(tenantName(selected.tenant_id))} /><div><strong>{tenantName(selected.tenant_id)}</strong><small>Room {roomName(selected.tenant_id)}</small></div><span className={`payment-status payment-status--${selected.status}`}>{statusLabel(selected.status)}</span></div>
        <div className="payment-period-summary">
          <span>{selectedBatch ? 'Total payment' : 'Payment amount'}</span>
          <strong>{paymentAmount(selectedBatch ? selected.batch_total : selected.amount, selected.invoice_id)}</strong>
          <span>{selectedBatch ? submissionPeriod(selected) : billingPeriod(selected.invoice_id, true)}</span>
        </div>
        <h3>Payment Information</h3><dl className="payment-information payment-record-facts">
          <div><dt>Payment Method</dt><dd>{selected.method === 'gcash' ? 'GCash' : show(selected.method).replaceAll('_', ' ')}</dd></div>
          <div><dt>Reference Number</dt><dd>{show(selected.reference_number)}</dd></div>
          <div><dt>Payment Date</dt><dd>{submissionDate.format(new Date(String(selected.created_at)))}</dd></div>
        </dl>
        {selectedBatch && <>
          <h3>Billing periods covered by this proof</h3>
          {coverage?.batch !== selectedBatch ? <p role="status">Loading billing periods…</p>
            : coverage.rows?.length ? <dl className="payment-information">
              {[...coverage.rows].sort((a, b) => {
                const start = (row: Row) => String(invoices.find(invoice => invoice.id === row.invoice_id)?.coverage_start ?? '');
                return start(a).localeCompare(start(b));
              }).map(row => <div key={String(row.id)}>
                <dt>{billingPeriod(row.invoice_id, true)}</dt><dd>{paymentAmount(row.amount, row.invoice_id)}</dd>
              </div>)}
            </dl> : <p role="alert">The billing periods for this proof could not be loaded.</p>}
        </>}
        <h3>Proof of Payment</h3>
        {selected.attachment_id ? <PaymentProofViewer key={String(selected.attachment_id)} attachmentId={String(selected.attachment_id)} /> : <p className="tenant-payment-proof">{selected.method === 'cash' ? 'Cash payment — verify receipt before approval.' : 'No payment proof attached.'}</p>}
        {selected.status === 'pending' ? <form key={String(selected.id)} className="operational-form payment-detail-form" onSubmit={review}>
          {selected.method === 'cash' && <label className="payment-confirmation">
            <input type="checkbox" name="cash_received" />
            <span><strong>Confirm cash received</strong><small>Reported recipient: {show(selected.cash_recipient)}. Check only after the admin receives the cash.</small></span>
          </label>}
          {selected.method === 'gcash' && <label className="payment-confirmation">
            <input type="checkbox" name="gcash_received" />
            <span><strong>Verify GCash transfer</strong><small>Check after matching the reference and total in the merchant account.</small></span>
          </label>}
          {selected.batch_total != null && Number(selected.batch_total) !== Number(selected.amount) &&
            <p>Your decision applies to all months covered by this proof.</p>}
          <div className="payment-review-actions"><button type="button" className="button payment-review-reject" disabled={busy} onClick={() => { setRejectError(''); setRejecting(true); }}>Reject</button><button className="button payment-review-confirm" name="status" value="approved" disabled={busy}>Confirm Payment</button></div>
        </form> : <div className={`payment-review-result payment-review-result--${selected.status}`}><strong>{selected.status === 'approved' ? '✓ Payment Verified' : 'ⓘ Payment Rejected'}</strong><p>{selected.status === 'approved' ? 'This payment has been confirmed by the admin.' : 'Please contact the admin regarding your payment submission.'}</p>{Boolean(selected.review_note) && <p>{show(selected.review_note)}</p>}</div>}
        <Link className="button button--secondary payment-tenant-link" href={tenantRecordLink(String(selected.tenant_id),
          assignments.find(row => row.tenant_id === selected.tenant_id && !row.ended_on)?.room_id as string | undefined)}>
          <Icon name="users" />Open Tenant Account
        </Link>
      </div>
    </section>}
    </MobileDetailSurface>
    </div>}
    <ResponsiveOverlay open={rejecting && Boolean(selected)} onClose={() => setRejecting(false)} title="Reject payment">
      <form key={String(selected?.id)} className="operational-form payment-detail-form" onSubmit={review}>
        <input type="hidden" name="status" value="rejected" />
        <label>Reason if rejected<textarea name="note" rows={3} maxLength={500} /></label>
        {rejectError && <p role="alert">{rejectError}</p>}
        <div className="ps-overlay__actions"><button className="button payment-review-reject" name="status" value="rejected" disabled={busy}>{busy ? 'Rejecting…' : 'Reject payment'}</button><button type="button" className="button button--secondary" disabled={busy} onClick={() => setRejecting(false)}>Cancel</button></div>
      </form>
    </ResponsiveOverlay>
  </div>;
}
