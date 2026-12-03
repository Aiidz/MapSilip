'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { tenantRentBalances } from '../lib/tenant-rent-balances.mjs';
import { manilaToday } from '../lib/room-context.mjs';
import { fetchOperationRows } from '../lib/workspace-loading';
import { FilterDropdown } from './FilterDropdown';
import { Icon } from './Icon';
import { CloseIcon } from './CloseIcon';
import { DataSkeleton } from './DataSkeleton';
import { ProfilePhoto } from './ProfilePhoto';
import { MobileDetailSurface } from './MobileDetailSurface';

type Row = Record<string, unknown>;
const statuses = { overdue: 'Overdue', unpaid: 'Unpaid · Not yet due', paid: 'Paid' };
const badgeStyles = { overdue: 'rejected', unpaid: 'pending', paid: 'approved' };
const filters = [['', 'All tenants'], ['overdue', 'Overdue'], ['unpaid', 'Unpaid'], ['paid', 'Paid']];
const dueDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function tenantRecordLink(tenantId: string, roomId?: string) {
  const query = new URLSearchParams(roomId ? { view: 'map', room: roomId, tenant: tenantId } : { view: 'tenants', tenant: tenantId });
  return `/management/rooms?${query}${roomId ? '#room-map-panel' : ''}`;
}

export function TenantRentBalances({ invoices, tenants, rooms, assignments, revision, directoryState, showOverdue }: {
  invoices: Row[];
  tenants: Row[];
  rooms: Row[];
  assignments: Row[];
  revision: number;
  showOverdue: boolean;
  directoryState: 'loading' | 'ready' | 'failed';
}) {
  const today = manilaToday();
  const [month, setMonth] = useState(showOverdue ? '' : today.slice(0, 7));
  const [status, setStatus] = useState(showOverdue ? 'overdue' : '');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [payments, setPayments] = useState<Row[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    fetchOperationRows('payments', controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setPayments(rows);
      setFailed(false);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision, retry]);

  const balances = useMemo(() => payments ? tenantRentBalances(invoices, payments, month, today) : [], [invoices, payments, month, today]);
  const names = new Map(tenants.map(tenant => [tenant.user_id, String(tenant.display_name || 'Former tenant')]));
  const references = new Map(tenants.map(tenant => [tenant.user_id, tenant.tenant_reference]));
  const activeRooms = new Map(assignments.filter(row => !row.ended_on).map(row => [row.tenant_id, String(row.room_id)]));
  const roomNumbers = new Map(rooms.map(room => [room.id, String(room.room_number)]));
  const months = new Set([today.slice(0, 7)]);
  for (const invoice of invoices) {
    const start = String(invoice.coverage_start).slice(0, 7);
    const end = String(invoice.coverage_end).slice(0, 7);
    const date = new Date(`${start}-01T00:00:00Z`);
    for (let period = start; period <= end && Number.isFinite(date.getTime());) {
      months.add(period);
      date.setUTCMonth(date.getUTCMonth() + 1);
      period = date.toISOString().slice(0, 7);
    }
  }
  const filtered = balances.map(balance => {
    const roomId = activeRooms.get(balance.tenantId);
    return { ...balance, roomId, roomNumber: roomNumbers.get(roomId), name: names.get(balance.tenantId) ?? 'Former tenant' };
  }).filter(row => (!status || row.status === status) &&
    `${row.name} ${references.get(row.tenantId) || ''} ${row.roomNumber ? `Room ${row.roomNumber}` : ''}`.toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name));
  const totals = (amounts: typeof balances[number]['amounts'], field: 'paid' | 'outstanding') =>
    amounts.map(amount => formatMoney(amount[field], amount.currency)).join(' · ');
  const selected = filtered.find(row => row.tenantId === selectedId);
  const periods = new Map<string, Row[]>();
  if (selected) for (const invoice of invoices) {
    if (invoice.tenant_id !== selected.tenantId) continue;
    const start = String(invoice.coverage_start);
    const end = String(invoice.coverage_end);
    const key = start.slice(0, 7) === end.slice(0, 7) ? start.slice(0, 7) : `${start}/${end}`;
    periods.set(key, [...(periods.get(key) ?? []), invoice]);
  }
  const contract = assignments.find(row => row.tenant_id === selected?.tenantId && !row.ended_on);
  if (contract?.started_on && contract.contract_end_on) {
    const cursor = new Date(String(contract.started_on).slice(0, 7) + '-01T00:00:00Z');
    const end = String(contract.contract_end_on).slice(0, 7);
    while (Number.isFinite(cursor.getTime())) {
      const key = cursor.toISOString().slice(0, 7);
      if (key > end) break;
      if (!periods.has(key) && ![...periods.values()].some(bills => bills.some(bill =>
        String(bill.coverage_start).slice(0, 7) <= key && String(bill.coverage_end).slice(0, 7) >= key))) periods.set(key, []);
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }
  const pendingInvoices = new Set(payments?.filter(payment => payment.status === 'pending').map(payment => payment.invoice_id));
  const matchesMonth = (bills: Row[]) => Boolean(month && bills.some(bill =>
    String(bill.coverage_start).slice(0, 7) <= month && String(bill.coverage_end).slice(0, 7) >= month));

  const loading = directoryState !== 'failed' && (!payments || directoryState === 'loading');
  const showTable = !failed && directoryState !== 'failed';

  return <div className={`payment-board${selected ? ' payment-board--details-open' : ''}`}>
  <section className="payment-list-column finance-ledger tenant-rent-balances" aria-labelledby="tenant-balances-title">
    <div className="finance-ledger__header"><h2 id="tenant-balances-title">Tenant balances</h2>
      {payments && directoryState === 'ready' && !failed && <span>{filtered.length} {filtered.length === 1 ? 'tenant' : 'tenants'}</span>}
      <button className="finance-search-toggle" type="button" aria-expanded={searchOpen}
        aria-label={searchOpen ? 'Close and clear tenant search' : 'Search tenant balances'}
        onClick={() => { if (searchOpen) setSearch(''); setSearchOpen(!searchOpen); }}>
        {searchOpen ? <CloseIcon /> : <Icon name="search" />}
      </button>
    </div>
    {searchOpen && <label className="payment-filter payment-filter--search"><Icon name="search" />
      <input type="search" aria-label="Search tenant or room" placeholder="Search tenant or room" value={search} onChange={event => setSearch(event.target.value)} />
    </label>}
    <div className="payment-filters">
      <div className="payment-status-filters" role="group" aria-label="Rent balance status">
        {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}
      </div>
      <FilterDropdown icon="calendar" label="Billing period" value={month} onChange={setMonth} options={[
        { value: '', label: 'All billing periods' },
        ...[...months].sort().reverse().map(value => ({
          value, label: new Date(`${value}-01T00:00:00Z`).toLocaleString('en-PH', { timeZone: 'UTC', month: 'long', year: 'numeric' }),
        })),
      ]} />
    </div>
    {failed && <p role="alert">Tenant balances could not be loaded. <button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
    {showTable && <div className="payment-table-panel"><div className="payment-table-scroll">
      <table className="payment-table" aria-label="Tenant rent balances">
        {(loading || filtered.length > 0) && <thead><tr>
          <th scope="col">Tenant / Room</th><th scope="col">Amount</th><th scope="col">Due date</th><th scope="col">Status</th>
        </tr></thead>}
        <tbody>{loading ? <tr><td colSpan={4}><DataSkeleton label="Loading tenant balances" variant="table" /></td></tr>
          : filtered.length ? filtered.map(row => {
            const roomLabel = row.roomNumber ? `Room ${row.roomNumber.replace(/^room\s+/i, '')}` : 'No current room';
            const identity = <span><strong>{row.name}</strong><small>{references.get(row.tenantId) ? `${references.get(row.tenantId)} · ` : ''}{roomLabel}
            </small></span>;
            return <tr key={row.tenantId} className={selectedId === row.tenantId ? 'is-selected' : ''}>
              <td><button type="button" className="payment-row-select" onClick={() => setSelectedId(row.tenantId)}
                aria-label={`View balances for ${row.name} · ${roomLabel}`}>
                <ProfilePhoto className="payment-tenant-avatar" userId={row.tenantId}
                  fallback={row.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()} />
                {identity}
              </button></td>
              <td>{totals(row.amounts, row.status === 'paid' ? 'paid' : 'outstanding')}
                <small className="payment-submitted-time balance-amount-note">{row.status === 'paid' ? 'Verified' : 'Outstanding'}</small></td>
              <td>{row.due ? <time dateTime={row.due}>{dueDate.format(new Date(row.due))}</time> : '—'}</td>
              <td><span className={`payment-status payment-status--${badgeStyles[row.status]}`}>
                {row.status === 'unpaid' ? <>
                  <span className="balance-status-full">{statuses.unpaid}</span>
                  <span className="balance-status-compact">Not due</span>
                </> : statuses[row.status]}
              </span></td>
            </tr>;
          }) : <tr><td colSpan={4}><div className="payment-empty">
            <span className="payment-empty__icon"><Icon name="fileSearch" /></span><strong>No tenant balances match this view</strong>
            <p>Try another billing period or change the filters.</p>
          </div></td></tr>}
        </tbody>
      </table>
    </div></div>}
  </section>
  <MobileDetailSurface open={Boolean(selected)} onClose={() => setSelectedId(undefined)} title="Balance Details">
    {selected && <section className="payment-details-panel payment-details-panel--selected" aria-label="Balance Details">
      <header className="detail-header payment-details-heading"><h2>Balance Details</h2><button className="detail-header__close" type="button" aria-label="Close balance details" onClick={() => setSelectedId(undefined)}><CloseIcon /></button></header>
      <div className="payment-selected-details tenant-payment-details__body balance-details">
        <div className="payment-detail-identity"><ProfilePhoto className="payment-tenant-avatar" userId={selected.tenantId} fallback={selected.name[0]} /><div><strong>{selected.name}</strong><small>{selected.roomNumber ? `Room ${selected.roomNumber.replace(/^room\s+/i, '')}` : 'No current room'}</small></div></div>
        {[...periods].sort(([a], [b]) => a.localeCompare(b)).map(([key, bills]) => {
          if (!bills.length) return <article key={key} className="payment-period-summary" data-current={month === key}>
            <div className="balance-details__period"><h3>{monthLabel.format(new Date(key + '-01'))}</h3><span>Not billed yet</span></div>
          </article>;
          const [balance] = tenantRentBalances(bills, payments ?? [], '', today);
          const [start, end] = key.split('/');
          const due = balance.due ?? bills.map(bill => String(bill.due_on)).sort()[0];
          const charged = balance.amounts.map(({ currency }) => formatMoney(bills.filter(bill => bill.currency === currency).reduce((sum, bill) => sum + Math.round(Number(bill.amount) * 100), 0), currency)).join(' · ');
          return <article key={key} className="payment-period-summary" data-current={matchesMonth(bills)}>
            <div className="balance-details__period"><h3>{end ? dueDate.formatRange(new Date(start), new Date(end)) : monthLabel.format(new Date(`${start}-01`))}</h3><span className={`payment-status payment-status--${badgeStyles[balance.status]}`}>{statuses[balance.status]}</span></div>
            <dl className="payment-information payment-record-facts">
              <div><dt>Due date</dt><dd>{dueDate.format(new Date(due))}</dd></div>
              <div><dt>Rent charged</dt><dd>{charged}</dd></div>
              <div><dt>Verified payments</dt><dd>{totals(balance.amounts, 'paid')}</dd></div>
              <div><dt>Remaining balance</dt><dd>{totals(balance.amounts, 'outstanding')}</dd></div>
            </dl>
            {bills.some(bill => pendingInvoices.has(bill.id)) && <small>Payment under review</small>}
          </article>;
        })}
        {names.has(selected.tenantId) && <div className="balance-details__links"><Link className="button button--secondary" href={tenantRecordLink(selected.tenantId)}>Open Full Profile</Link>
          {selected.roomId && <Link className="button button--secondary" href={tenantRecordLink(selected.tenantId, selected.roomId)}>View on Map</Link>}</div>}
      </div>
    </section>}
  </MobileDetailSurface>
  </div>;
}

function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency }).format(cents / 100);
}
