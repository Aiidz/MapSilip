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

type Row = Record<string, unknown>;
const statuses = { overdue: 'Overdue', unpaid: 'Unpaid · Not yet due', paid: 'Paid' };
const badgeStyles = { overdue: 'rejected', unpaid: 'pending', paid: 'approved' };
const filters = [['', 'All tenants'], ['overdue', 'Overdue'], ['unpaid', 'Unpaid'], ['paid', 'Paid']];
const dueDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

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

  useEffect(() => {
    const controller = new AbortController();
    fetchOperationRows('payments', controller.signal, { status: 'approved' }).then(rows => {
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
    amounts.map(amount => new Intl.NumberFormat('en-PH', { style: 'currency', currency: amount.currency }).format(amount[field] / 100)).join(' · ');

  const loading = directoryState !== 'failed' && (!payments || directoryState === 'loading');
  const showTable = !failed && directoryState !== 'failed';

  return <section className="payment-list-column finance-ledger tenant-rent-balances" aria-labelledby="tenant-balances-title">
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
              {names.has(row.tenantId) && <Icon className="tenant-balance-shortcut" name={row.roomId ? 'map' : 'users'} />}
            </small></span>;
            return <tr key={row.tenantId}>
              <td>{names.has(row.tenantId) ? <Link className="payment-row-select" href={tenantRecordLink(row.tenantId, row.roomId)}
                aria-label={`${row.roomId ? 'View on map' : 'View tenant'} · ${row.name} · ${roomLabel}`}
                title={row.roomId ? 'Open tenant on the building map' : 'Open tenant account'}>
                <ProfilePhoto className="payment-tenant-avatar" userId={row.tenantId}
                  fallback={row.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()} />
                {identity}
              </Link> : <div className="payment-row-select">{identity}</div>}</td>
              <td>{totals(row.amounts, row.status === 'paid' ? 'paid' : 'outstanding')}
                <small className="payment-submitted-time">{row.status === 'paid' ? 'Verified' : 'Outstanding'}</small></td>
              <td>{row.due ? <time dateTime={row.due}>{dueDate.format(new Date(row.due))}</time> : '—'}</td>
              <td><span className={`payment-status payment-status--${badgeStyles[row.status]}`}>{statuses[row.status]}</span></td>
            </tr>;
          }) : <tr><td colSpan={4}><div className="payment-empty">
            <span className="payment-empty__icon"><Icon name="fileSearch" /></span><strong>No tenant balances match this view</strong>
            <p>Try another billing period or change the filters.</p>
          </div></td></tr>}
        </tbody>
      </table>
    </div></div>}
  </section>;
}
