'use client';

import { useAccountRevision } from './useAccountRevision';
import { useWorkspaceView } from './useWorkspaceView';
import { parseEmergencyContact } from '../lib/emergency-contact';
import { PaymentProofViewer } from './PaymentProofViewer';
import { MissingContractUpload } from './MissingContractUpload';
import { CalendarDateInput } from './CalendarDateInput';
import { genderLabel, matchesRoomPolicy } from '../lib/tenant-gender';

import { CloseIcon } from "./CloseIcon";

import { DataSkeleton } from './DataSkeleton';

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ProfilePhoto } from './ProfilePhoto';
import { Icon } from './Icon';
import { MobileDetailSurface, useMobileDetailSurface } from './MobileDetailSurface';
import { ResponsiveOverlay } from './ResponsiveOverlay';
import { ManagementBuildingMap } from './ManagementBuildingMap';
import { PageHeader } from './ui';

type Row = Record<string,unknown>;
type View = 'map' | 'tenants';
const value = (item: unknown) => item == null || item === '' ? '—' : String(item);
const formatPhp = (amount: unknown) => Number.isFinite(Number(amount))
  ? new Intl.NumberFormat('en-PH',{ style:'currency',currency:'PHP',maximumFractionDigits:0 }).format(Number(amount)) : '—';
const formatMonth = (timestamp: unknown) => timestamp ? new Intl.DateTimeFormat('en-PH',{ month:'short',year:'numeric',timeZone:'Asia/Manila' }).format(new Date(String(timestamp))) : '—';
const paymentStatus = (status: unknown) => status === 'approved' ? 'Verified' : status === 'pending' ? 'For Review' : status === 'rejected' ? 'Rejected' : value(status);
async function allRows(resource: string, tenantId?: string) {
  const rows: Row[] = [];
  for (let page=1;page<=25;page++) {
    const tenantFilter = tenantId ? `&tenantId=${encodeURIComponent(tenantId)}` : '';
    const response = await fetch(`/api/operations?resource=${resource}&page=${page}&pageSize=100${tenantFilter}`);
    if (!response.ok) throw new Error();
    const result = await response.json(); rows.push(...result.rows);
    if (rows.length >= result.count) break;
  }
  return rows;
}
async function allTenantRows() {
  const rows: Row[] = [];
  for (let page=1;page<=25;page++) {
    const response = await fetch(`/api/tenants/directory?page=${page}&pageSize=100&status=`);
    if (!response.ok) throw new Error();
    const result = await response.json(); rows.push(...result.rows);
    if (rows.length >= result.count) break;
  }
  return rows;
}

export function RoomManagementWorkspace({ initialView = 'map', initialTenantId, initialMapRoomId, initialMapTenantId }: { initialView?: View; initialTenantId?: string; initialMapRoomId?: string; initialMapTenantId?: string }) {
  const revision = useAccountRevision();
  const [view,setView] = useWorkspaceView<View>(initialView, 'map', 'tenant', 'room');
  const [rooms,setRooms] = useState<Row[]>([]);
  const [tenants,setTenants] = useState<Row[]>([]);
  const [assignments,setAssignments] = useState<Row[]>([]);
  const [filter,setFilter] = useState('all');
  const [filterOpen,setFilterOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [search,setSearch] = useState('');
  const [selected,setSelected] = useState<Row | null>(null);
  const [tenantHistory,setTenantHistory] = useState<{ payments: Row[]; concerns: Row[]; loading: boolean; error: string }>({ payments:[],concerns:[],loading:false,error:'' });
  const tenantSelection = useRef(0);
  const initialSelectionDone = useRef(false);
  const [form,setForm] = useState<'room' | 'assignment' | null>(null);
  const [moveSearch,setMoveSearch] = useState('');
  const [message,setMessage] = useState('');
  const [endingTenant,setEndingTenant] = useState<{ id: string; name: string } | null>(null);
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const load = useCallback(async () => {
    try { const [roomList,tenantList,assignmentList] = await Promise.all([allRows('rooms'),allTenantRows(),allRows('assignments')]);
      setRooms(roomList);
      setSelected(current => {
        if (current?.user_id) return tenantList.find(tenant => tenant.user_id === current.user_id) ?? current;
        return current?.id ? roomList.find(room => room.id === current.id) ?? current : current;
      });
      setTenants(tenantList);setAssignments(assignmentList);setMessage(''); }
    catch { setMessage('Room records could not be loaded.'); }
    finally { setLoading(false); }
  },[]);
  useEffect(() => { const timer=window.setTimeout(() => void load(),0);return () => window.clearTimeout(timer); },[load, revision]);
  useEffect(() => {
    function closeFilter(event: PointerEvent) {
      if (!filterMenuRef.current?.contains(event.target as Node)) setFilterOpen(false);
    }
    document.addEventListener('pointerdown',closeFilter);
    return () => document.removeEventListener('pointerdown',closeFilter);
  },[]);
  const activeAssignment = (tenantId: unknown) => assignments.find(row => row.tenant_id === tenantId && !row.ended_on);
  const roomOf = (tenantId: unknown) => rooms.find(room => room.id === activeAssignment(tenantId)?.room_id);
  const floorFilters = [...new Set(rooms.map(room => String(room.floor_label || '').trim()).filter(Boolean))];
  const filterOptions = [{ value:'all', label:'All Tenants', icon:'users' as const },
    ...floorFilters.map(floor => ({ value:floor, label:floor, icon:'map' as const })),
    ...(filter === 'rooms' ? [{ value:'rooms', label:'Rooms', icon:'map' as const }] : [])];
  const occupied = assignments.filter(row => !row.ended_on);
  const slots = rooms.reduce((sum,room) => sum + Number(room.capacity || 0),0);
  const available = rooms.filter(room => room.availability === 'available').reduce((sum,room) =>
    sum + Math.max(0,Number(room.capacity || 0)-occupied.filter(row => row.room_id === room.id).length),0);
  const slotOf = (tenantId: unknown) => {
    const assignment = activeAssignment(tenantId);
    if (!assignment) return null;
    const roomAssignments = occupied.filter(row => row.room_id === assignment.room_id).sort((a,b) =>
      String(a.started_on).localeCompare(String(b.started_on)) || String(a.created_at).localeCompare(String(b.created_at)));
    const position = roomAssignments.findIndex(row => row.tenant_id === tenantId);
    return position < 0 ? null : position + 1;
  };
  const summary = [
    ['Total Slots',slots,'Total tenant capacity'],['Occupied Slots',occupied.length,'Slots assigned to tenants'],
    ['Available Slots',available,'Slots open for assignment'],
    ['Tenants to Assign',tenants.filter(tenant => tenant.status === 'active' && !activeAssignment(tenant.user_id)).length,'Awaiting room assignment'],
  ];
  const roomsById = new Map(rooms.map(room => [room.id, room]));
  const tenantRooms = new Map(occupied.map(assignment => [assignment.tenant_id, roomsById.get(assignment.room_id)]));
  const roomNumberOf = (tenantId: unknown) => String(tenantRooms.get(tenantId)?.room_number ?? '').trim().replace(/^room\s+/i, '');
  const people = tenants.filter(tenant => {
    if (filter !== 'all' && filter !== 'rooms' && tenantRooms.get(tenant.user_id)?.floor_label !== filter) return false;
    return `${tenant.display_name || ''} ${tenant.tenant_reference || ''}`.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => {
    const roomA = roomNumberOf(a.user_id);
    const roomB = roomNumberOf(b.user_id);
    return Number(!roomA) - Number(!roomB)
      || roomA.localeCompare(roomB, undefined, { numeric: true })
      || String(a.display_name ?? '').localeCompare(String(b.display_name ?? ''));
  });
  const roomResults = rooms.filter(room => String(room.room_number || '').toLowerCase().includes(search.toLowerCase()));
  const emergencyContact = parseEmergencyContact(String(selected?.emergency_contact ?? ''));
  const selectedAssignment = selected?.user_id ? activeAssignment(selected.user_id) : undefined;
  const selectedRoom = selected?.user_id ? roomOf(selected.user_id) : undefined;
  const moveTargets = rooms
    .filter(room => room.availability === 'available' && matchesRoomPolicy(room.gender_policy, selected?.gender) &&
      `${room.room_number} ${room.floor_label}`.toLowerCase().includes(moveSearch.toLowerCase()))
    .sort((a, b) => String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }));
  async function selectTenant(row: Row) {
    setSelected(row); setForm(null); setTenantHistory({ payments:[],concerns:[],loading:true,error:'' });
    const selection = ++tenantSelection.current;
    try {
      const [payments,concerns] = await Promise.all([allRows('payments',String(row.user_id)),allRows('concerns',String(row.user_id))]);
      if (selection === tenantSelection.current) setTenantHistory({ payments,concerns,loading:false,error:'' });
    } catch {
      if (selection === tenantSelection.current) setTenantHistory({ payments:[],concerns:[],loading:false,error:'Tenant history could not be loaded.' });
    }
  }
  useEffect(() => {
    if (loading || !initialTenantId || initialSelectionDone.current) return;
    const match = tenants.find(row => row.user_id === initialTenantId);
    const timer = window.setTimeout(() => {
      initialSelectionDone.current = true;
      if (match) void selectTenant(match);
      else setMessage('That tenant is not available in the directory.');
    }, 0);
    return () => window.clearTimeout(timer);
  // Initial deep link is handled once after the authorized directory loads.
  }, [loading, tenants, initialTenantId]);
  async function operate(action: string, data: Record<string,unknown>) {
    const response = await fetch('/api/operations',{ method:'POST',headers:{ 'Content-Type':'application/json' },body:JSON.stringify({ action,data }) });
    if (!response.ok) throw new Error('The change could not be saved. Check the details and try again.');
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();if (!form || busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    setBusy(true);
    try {
      if (form === 'room') await operate(selected?.id ? 'room.update' : 'room.create',{
        ...data,...(selected?.id ? { id:selected.id, floor_label:selected.floor_label } : {}) });
      else {
        if (!moveTargets.some(room => room.id === data.room_id)) {
          throw new Error('Select an available room that matches the tenant’s gender.');
        }
        await operate('room.assign', { ...data, tenant_id: selected?.user_id });
      }
      setForm(null);setMessage('Saved successfully.');await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The change could not be saved.'); }
    finally { setBusy(false); }
  }
  async function endTenancy() {
    if (busy || !endingTenant) return;
    const tenantId = endingTenant.id;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/tenants/directory', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deactivate', id: tenantId }),
      });
      if (!response.ok) throw new Error();
      setSelected(current => current?.user_id === tenantId ? { ...current, status: 'inactive' } : current);
      setEndingTenant(null);
      await load();
    } catch { setMessage('Could not end the tenancy. Please try again.'); }
    finally { setBusy(false); }
  }

  function handleViewKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='tab']")];
    const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | undefined;
    if (event.key === 'ArrowRight') next=(current+1)%tabs.length;
    if (event.key === 'ArrowLeft') next=(current-1+tabs.length)%tabs.length;
    if (event.key === 'Home') next=0;
    if (event.key === 'End') next=tabs.length-1;
    if (next === undefined) return;
    event.preventDefault();tabs[next].focus();setView(tabs[next].id === 'room-map-tab' ? 'map' : 'tenants');
  }
  const mobile = useMobileDetailSurface();
  const movingInSheet = mobile && form === 'assignment';
  const assignmentTitle = selectedAssignment ? 'Move tenant' : 'Assign room';
  const resetMoveSheetScroll = useCallback((node: HTMLFormElement | null) => {
    const body = node?.closest('.mobile-record-details .ps-overlay__body');
    if (body) body.scrollTop = 0;
  }, []);
  const assignmentForm = selected && <form key={String(selected.user_id)} className="tenant-move-flow tenant-move-flow--overlay" ref={resetMoveSheetScroll} onSubmit={save}>
        <p className="tenant-move-flow__intro">{selectedAssignment ? `Choose a new room for ${value(selected.display_name)}.` : `Choose a room for ${value(selected.display_name)}.`}</p>
        <div className="tenant-move-flow__layout">
          <section className="tenant-move-flow__current"><h3>Tenant</h3><div className="tenant-move-flow__resident"><ProfilePhoto key={String(selected.user_id)} className="room-list-avatar" userId={String(selected.user_id)} fallback={String(selected.display_name || '?').slice(0,1)} /><div><strong>{value(selected.display_name)}</strong><small>{value(selected.email)}</small></div></div><dl><div><dt>Current Room</dt><dd>{selectedRoom ? `Room ${value(selectedRoom.room_number)}` : 'No room assigned'}</dd></div><div><dt>Floor</dt><dd>{value(selectedRoom?.floor_label)}</dd></div>{selectedAssignment && <div><dt>Current Slot</dt><dd>{slotOf(selected.user_id) ? `Slot ${slotOf(selected.user_id)}` : '—'}</dd></div>}</dl></section>
          <section className="tenant-move-flow__destination"><label className="tenant-move-flow__search">Search rooms<input type="search" value={moveSearch} onChange={event => setMoveSearch(event.target.value)} placeholder="Search room or floor" /></label><div className="tenant-move-flow__list-head"><h3>Available Rooms</h3><span>{moveTargets.length} {moveTargets.length === 1 ? 'room' : 'rooms'}</span></div><div className="tenant-move-flow__rooms">{moveTargets.length ? moveTargets.map(room => <label className="tenant-move-flow__room" key={String(room.id)}><input type="radio" name="room_id" value={String(room.id)} required /><span><strong>Room {value(room.room_number)}</strong><small>{value(room.floor_label)} · {value(room.capacity)} slots</small></span><span className="tenant-move-flow__available">Available</span></label>) : <p className="tenant-move-flow__empty">{moveSearch ? 'No available rooms match your search.' : 'No available rooms match this tenant’s room policy.'}</p>}</div></section>
        </div>
        <div className="tenant-move-flow__footer"><label>Start date<CalendarDateInput name="started_on" required /></label><div><button className="button button--secondary" type="button" onClick={() => setForm(null)}>Cancel</button><button className="button button--primary" disabled={busy || moveTargets.length === 0}>{busy ? 'Saving…' : selectedAssignment ? 'Confirm Move' : 'Confirm Assignment'}</button></div></div>
      </form>;
  return <div className={`room-management room-management--${view}`}><PageHeader title="Room Management" />
    <section className="room-summary" aria-label="Room occupancy summary">{summary.map(([title,count,detail],index) => <article
      className={`room-summary__card${index === 0 ? ' room-summary__card--highlight' : ''}`} key={String(title)}>
      <span className="room-summary__title">{title}</span><strong>{loading ? '—' : count}</strong><small>{detail}</small>
    </article>)}</section>
    {message && <p role="status">{message} <button type="button" onClick={() => void load()}>Refresh</button></p>}
    <div className="room-tabs" role="tablist" aria-label="Room management views" onKeyDown={handleViewKeyDown}>
      <button className={view === 'map' ? 'is-active' : ''} type="button" role="tab" id="room-map-tab" aria-selected={view === 'map'} aria-controls="room-map-panel" onClick={() => setView('map')}><Icon name="map" />Building View</button>
      <button className={view === 'tenants' ? 'is-active' : ''} type="button" role="tab" id="room-tenants-tab" aria-selected={view === 'tenants'} aria-controls="room-tenants-panel" onClick={() => { if (filter==='rooms') { tenantSelection.current += 1;setFilter('all');setSelected(null);setSearch('');setForm(null); }setView('tenants'); }}><Icon name="users" />Tenant List</button>
    </div>
    <section className="room-workspace room-workspace--building" id="room-map-panel" role="tabpanel" aria-labelledby="room-map-tab" hidden={view !== 'map'}>
      {view === 'map' && <ManagementBuildingMap onRecordsChanged={load} initialSelectedRoomId={initialMapRoomId} initialSelectedTenantId={initialMapTenantId}
        onOpenRoomRecord={room => { tenantSelection.current += 1;setFilter('rooms');setSelected({ ...room });setForm(null);setView('tenants'); }} />}
    </section>
    <section className="tenant-list-workspace" id="room-tenants-panel" role="tabpanel" aria-labelledby="room-tenants-tab" hidden={view !== 'tenants'}>
      <aside className="tenant-list-panel" aria-label="Tenant list filters"><div className="tenant-list-filter" ref={filterMenuRef} onKeyDown={event => { if (event.key === 'Escape') { setFilterOpen(false);filterMenuRef.current?.querySelector<HTMLButtonElement>('.tenant-list-filter__trigger')?.focus(); } }}>
        <button type="button" className="tenant-list-filter__trigger" aria-label="Tenant filter" aria-haspopup="listbox" aria-expanded={filterOpen} aria-controls="tenant-list-filter-options" onClick={() => setFilterOpen(open => !open)}>
          <Icon name={filter === 'all' || filter === 'rooms' ? 'users' : 'map'} /><span>{filterOptions.find(option => option.value === filter)?.label ?? 'All Tenants'}</span><Icon className="tenant-list-filter__chevron" name="chevron" />
        </button>
        {filterOpen && <div className="tenant-list-filter__menu" id="tenant-list-filter-options" role="listbox" aria-label="Filter tenants by floor">
          {filterOptions.map(option => <button type="button" role="option" aria-selected={filter === option.value} className={filter === option.value ? 'is-selected' : ''} key={option.value} onClick={() => { tenantSelection.current += 1;setFilter(option.value);setSelected(null);setSearch('');setForm(null);setFilterOpen(false); }}>
            <Icon name={option.icon} /><span>{option.label}</span>{filter === option.value && <span className="tenant-list-filter__check" aria-hidden="true">✓</span>}
          </button>)}
        </div>}
      </div>
        <label className="tenant-list-search"><Icon name="search" /><input aria-label={filter==='rooms'?'Search rooms':'Search tenants'} placeholder={filter==='rooms'?'Search room...':'Search tenant...'} value={search} onChange={event => setSearch(event.target.value)} /></label>
        {loading && !rooms.length && !tenants.length ? <DataSkeleton /> : (filter==='rooms' ? roomResults : people).length ? <div className="room-list-records">{(filter==='rooms' ? roomResults : people).map(row => {
          const roomNumber = roomNumberOf(row.user_id);
          const roomLabel = roomNumber ? `Room ${roomNumber}` : 'Awaiting room assignment';
          const name = value(filter === 'rooms' ? row.room_number : row.display_name);
          return <button type="button" key={String(row.id || row.user_id)} className="room-list-record" onClick={() => { if (filter==='rooms') { tenantSelection.current += 1;setSelected(row);setForm(null); } else void selectTenant(row); }}>
          {filter === 'rooms' ? <span className="room-list-avatar">{String((filter==='rooms' ? row.room_number : row.display_name) || '?').slice(0,1).toUpperCase()}</span> : <ProfilePhoto key={String(row.user_id ?? row.id)} className="room-list-avatar" userId={filter === 'rooms' ? undefined : String(row.user_id)} fallback={String((filter==='rooms' ? row.room_number : row.display_name) || '?').slice(0,1).toUpperCase()} />}<span><strong title={name}>{name}</strong><small>{filter==='rooms' ? `${row.floor_label} · ${row.capacity} slots` : `${row.tenant_reference ? `${row.tenant_reference} · ` : ''}${roomLabel}`}</small></span>
        </button>; })}</div> : <p className="tenant-list-empty">No records to display.</p>}
      </aside>
      <MobileDetailSurface open={Boolean(selected)} onClose={() => { tenantSelection.current += 1; setSelected(null); setForm(null); }} title={movingInSheet ? assignmentTitle : filter === 'rooms' ? 'Room Details' : 'Tenant Details'}>{movingInSheet ? assignmentForm : <section className="tenant-details-panel" aria-labelledby="tenant-details-title"><header className="detail-header payment-details-heading"><h2 id="tenant-details-title">{filter==='rooms'?'Room Details':'Tenant Details'}</h2>{selected && <button type="button" className="detail-header__close" aria-label="Close details" onClick={() => { tenantSelection.current += 1;setSelected(null); }}><CloseIcon /></button>}</header>
        {selected ? <div className="room-selected-details">
          {filter==='rooms' ? <><h3>Room {value(selected.room_number)}</h3><p>Floor: {value(selected.floor_label)}</p><p>Capacity: {value(selected.capacity)}</p><p>Availability: {value(selected.availability)}</p><p>Occupants: {occupied.filter(row => row.room_id === selected.id).length}</p>
            <button className="button button--secondary" type="button" onClick={() => setForm('room')}>Edit room</button></>
            : <div className="room-tenant-detail">
              <div className="room-tenant-detail__identity"><ProfilePhoto key={String(selected.user_id)} className="room-list-avatar" userId={String(selected.user_id)} fallback={String(selected.display_name || '?').slice(0,1)} /><div><strong>{value(selected.display_name)}</strong><small>{value(selected.email)}</small></div></div>
              {tenantHistory.error && <p role="alert" className="room-tenant-detail__error">{tenantHistory.error}</p>}
              <div className="room-tenant-detail__grid">
                <section className="room-tenant-detail__tile"><h3>Personal Information</h3><dl>
                  <div><dt>Tenant ID</dt><dd>{value(selected.tenant_reference)}</dd></div><div><dt>Full Name</dt><dd>{value(selected.display_name)}</dd></div><div><dt>Gender</dt><dd>{genderLabel(selected.gender)}</dd></div><div><dt>Contact Number</dt><dd>{value(selected.phone)}</dd></div><div><dt>Email Address</dt><dd>{value(selected.email)}</dd></div>
                </dl><hr /><h4>Emergency Contact</h4><dl><div><dt>Name</dt><dd>{value(emergencyContact.name)}</dd></div><div><dt>Relationship</dt><dd>{value(emergencyContact.relationship)}</dd></div><div><dt>Phone Number</dt><dd>{value(emergencyContact.phone)}</dd></div></dl></section>
                <section className="room-tenant-detail__tile"><h3>Contract Details</h3><dl>
                  <div><dt>Room Assignment</dt><dd>{selectedRoom ? `Room ${value(selectedRoom.room_number)}` : 'Unassigned'}</dd></div><div><dt>Contract Start Date</dt><dd>{value(selectedAssignment?.started_on)}</dd></div><div><dt>Contract End Date</dt><dd>{value(selectedAssignment?.contract_end_on)}</dd></div><div><dt>Monthly Rent</dt><dd>{(selectedAssignment?.contract_monthly_rent ?? selectedRoom?.monthly_rent) == null ? 'Not set' : formatPhp(selectedAssignment?.contract_monthly_rent ?? selectedRoom?.monthly_rent)}</dd></div><div><dt>Account status</dt><dd>{value(selected.status)}</dd></div>
                </dl>{selectedAssignment?.contract_attachment_id ? <PaymentProofViewer key={String(selectedAssignment.contract_attachment_id)} attachmentId={String(selectedAssignment.contract_attachment_id)} kind="contract" /> : selectedAssignment ? <MissingContractUpload key={String(selectedAssignment.id)} assignmentId={String(selectedAssignment.id)} onLinked={id => setAssignments(rows => rows.map(row => row.id === selectedAssignment.id ? { ...row, contract_attachment_id: id } : row))} /> : <p>Assign a room before uploading a rental contract.</p>}</section>
                <section className="room-tenant-detail__tile"><h3>Payment History</h3>{tenantHistory.loading ? <DataSkeleton label="Loading payment history" variant="table" count={2} /> : tenantHistory.error ? <p className="room-tenant-detail__empty">Payment history is unavailable.</p> : tenantHistory.payments.length ? <div className="room-tenant-detail__table-wrap"><table><thead><tr><th>Month</th><th>Amount</th><th>Status</th></tr></thead><tbody>{tenantHistory.payments.slice(0,3).map(payment => <tr key={String(payment.id)}><td>{formatMonth(payment.created_at)}</td><td>{formatPhp(payment.amount)}</td><td><span className={`room-tenant-detail__payment-status room-tenant-detail__payment-status--${String(payment.status)}`}>{paymentStatus(payment.status)}</span></td></tr>)}</tbody></table></div> : <p className="room-tenant-detail__empty">No payment records to display.</p>}<a className="room-tenant-detail__view-all" href={`/management/payments?search=${encodeURIComponent(String(selected.display_name ?? ''))}`}>View All Records</a></section>
                <section className="room-tenant-detail__tile"><h3>Concerns &amp; Suggestions</h3>{tenantHistory.loading ? <DataSkeleton label="Loading concerns" variant="details" count={2} /> : tenantHistory.error ? <p className="room-tenant-detail__empty">Concern history is unavailable.</p> : <div className="room-tenant-detail__stats"><div><strong>{tenantHistory.concerns.length}</strong><span>Total submissions</span></div><div><strong>{tenantHistory.concerns.filter(concern => concern.status !== 'resolved').length}</strong><span>Unresolved</span></div></div>}<a className="room-tenant-detail__view-all" href={`/management/concerns?tenant=${encodeURIComponent(String(selected.user_id))}`}>View All Records</a></section>
              </div>
              <div className="room-tenant-detail__actions">
                {selected.status === 'active' && <button className={`button ${selectedAssignment ? 'button--primary' : 'button--secondary'}`}
                  type="button" disabled={busy} onClick={() => setForm('assignment')}>{selectedAssignment ? 'Move tenant' : 'Assign room'}</button>}
                {(selected.status === 'active' || selectedAssignment) && <button className="button button--secondary" type="button"
                  disabled={busy} onClick={() => {
                    setMessage('');
                    setEndingTenant({ id: String(selected.user_id), name: value(selected.display_name) });
                  }}>End tenancy</button>}
              </div>
              {message && <p role="status">{message}</p>}
            </div>}
        </div> : <div className="room-details-empty"><span className="room-details-empty__icon"><Icon name="fileSearch" /></span><strong>{filter==='rooms'?'No Room Selected':'No Tenant Selected'}</strong><p>Select a record from the list to view its details.</p></div>}
      </section>}</MobileDetailSurface>
    </section>
    <ResponsiveOverlay
      open={form === 'room' && Boolean(selected)}
      onClose={() => setForm(null)}
      title="Edit room"
      description="Update the room record. Changes are visible to staff immediately."
      variant="dialog"
    >
      {selected && <form key={String(selected.id)} className="operational-form room-detail-form" onSubmit={save}>
        <label>Room number<input name="room_number" defaultValue={value(selected.room_number).replace('—','')} maxLength={32} required /></label>
        <label>Capacity<input name="capacity" type="number" min={1} max={100} defaultValue={Number(selected.capacity || 1)} required /></label>
        <label>Monthly rent per tenant (₱)<input name="monthly_rent" type="number" min="0.01" step="0.01" defaultValue={selected.monthly_rent == null ? '' : Number(selected.monthly_rent)} /></label><label>Room policy<select name="gender_policy" defaultValue={String(selected.gender_policy || 'any')}><option value="any">Unrestricted</option><option value="male">Boys only</option><option value="female">Girls only</option></select></label><label>Availability<select name="availability" defaultValue={String(selected.availability)}><option value="available">Available</option><option value="reserved">Reserved</option><option value="maintenance">Maintenance</option></select></label>
        <div className="ps-overlay__actions room-edit-actions"><button type="button" className="button button--secondary" disabled={busy} onClick={() => setForm(null)}>Cancel</button><button type="submit" className="button button--primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button></div>
      </form>}
    </ResponsiveOverlay>
    <ResponsiveOverlay
      open={!mobile && form === 'assignment' && Boolean(selected)}
      onClose={() => setForm(null)}
      title={assignmentTitle}
      description={selected ? `${value(selected.display_name)} · ${selectedRoom ? `Room ${value(selectedRoom.room_number)}` : 'No room assigned'}` : undefined}
      variant="drawer"
    >
      {!mobile && assignmentForm}
    </ResponsiveOverlay>
    <ResponsiveOverlay
      open={Boolean(endingTenant)}
      onClose={() => { setEndingTenant(null); setMessage(''); }}
      dismissible={!busy}
      title="End tenancy"
      description={endingTenant ? `End tenancy for ${endingTenant.name}?` : undefined}
    >
      <p>This blocks the tenant’s account access and releases their room assignment. Their records are kept.</p>
      {message && <p role="alert">{message}</p>}
      <div className="ps-overlay__actions">
        <button type="button" className="button button--secondary" disabled={busy}
          onClick={() => { setEndingTenant(null); setMessage(''); }}>Cancel</button>
        <button type="button" className="button button--danger" disabled={busy}
          onClick={() => void endTenancy()}>{busy ? 'Ending tenancy…' : 'End tenancy'}</button>
      </div>
    </ResponsiveOverlay>
  </div>;
}
