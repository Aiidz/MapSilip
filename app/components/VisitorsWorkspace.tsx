'use client';

import { useAccountRevision } from './useAccountRevision';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, PageHeader } from './ui';
import { ProfilePhoto } from './ProfilePhoto';
import { Icon } from './Icon';
import { DataSkeleton } from './DataSkeleton';
import { VisitorFormPreview } from './VisitorFormPreview';

import { visitPhase, visitTime as time, type Visit } from '../lib/visit-schedule';
import { useVisitClock } from './useVisitSchedule';

const visitDateLabel = new Intl.DateTimeFormat('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function VisitorsWorkspace({ tenant = false, visitId, embedded = false }: { tenant?:boolean; visitId?:string; embedded?: boolean }) {
  const revision = useAccountRevision();
  const now = useVisitClock();
  const [rows,setRows] = useState<(Visit & { tenant_id?: string; requester_name?: string | null })[]>([]);
  const [page,setPage] = useState(1);
  const [count,setCount] = useState(0);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('All');
  const [formOpen,setFormOpen] = useState(false);
  const load = useCallback(async (signal?:AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/operations?${new URLSearchParams({resource:'visits',register: '1',page:String(page),search:query,...(filter === 'All' ? {} : { visitPeriod: filter }),...(visitId ? {recordId:visitId} : {})})}`,{signal});
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!signal?.aborted) { setRows(result.rows);setCount(result.count);setError(''); }
    } catch { if (!signal?.aborted) setError('Visits could not be loaded. Please try again.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  },[page,query,visitId,filter,tenant]);
  useEffect(() => { const controller = new AbortController();const timer=setTimeout(()=>void load(controller.signal),150);return()=>{clearTimeout(timer);controller.abort();}; },[load, revision]);
  async function cancel(id:string) {
    if (busy || !window.confirm('Cancel this planned visit?')) return;
    setBusy(id);
    try {
      const response=await fetch('/api/operations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'visit.cancel',data:{id}})});
      if (!response.ok) throw new Error();
      await load();
    } catch { setError('The visit could not be cancelled. Please try again.'); }
    finally { setBusy(''); }
  }
  async function confirmDeparture(id: string, until?: string) {
    setBusy(id);
    try {
      const response = await fetch('/api/operations', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'visit.departure', data: { id, until } }) });
      if (!response.ok) throw new Error();
      await load();
    } catch { setError('Could not update the visit. Please check the time and try again.'); }
    finally { setBusy(''); }
  }
  return <div className={tenant ? "visitors-workspace tenant-visitor-list" : "visitors-workspace visitor-register"}>
    {!embedded && <PageHeader title="Visitors" description={tenant ? 'Plan time with the people you’re expecting.' : 'Keep track of planned visits to the dormitory.'} action={tenant && <button className="button button--primary" onClick={()=>setFormOpen(true)}><Icon name="users" />Plan a visit</button>} />}
    <div className="visitors-toolbar"><label className="notifications-search"><Icon name="search" /><span className="sr-only">Search visitors</span><input type="search" placeholder="Search visitors…" value={query} onChange={event=>{setQuery(event.target.value);setPage(1);}} /></label>
      <div className="visitors-tabs" aria-label="Filter visits">{['All','Upcoming','Past','Cancelled'].map(label=><button key={label} aria-pressed={filter===label} onClick={()=>{setFilter(label);setPage(1);}}>{label === 'Upcoming' ? 'Today & later' : label === 'Past' ? 'Earlier' : label}</button>)}</div>
    </div>
    {error && <p role="alert">{error} <button onClick={()=>void load()}>Retry</button></p>}
    {loading ? <DataSkeleton label="Loading visits" /> : <section className="visitors-feed" aria-label="Planned visits">
      {rows.map(row=>{
        const phase = visitPhase(row, now);
        const canCancel = tenant && row.owned && phase === 'Planned';
        const canCheckOut = tenant && row.owned && row.tracksDeparture
          && (phase === 'Scheduled now' || phase === 'Departure unconfirmed');
        const canExtend = canCheckOut && row.departure_time && row.departure_time < '22:00'
          && now < Date.parse(`${row.visit_on}T22:00:00+08:00`);
        const heading = row.requester_name || (row.owned ? 'You' : tenant ? 'Roommate' : 'Tenant name unavailable');
        const guests = row.visitor_name.split(' · ');
        return <article className="visitor-card" key={row.id}>
        <header>
          <ProfilePhoto className="visitor-avatar" userId={!tenant ? row.tenant_id : undefined} visitId={tenant ? row.id : undefined}
            fallback={heading.slice(0, 1).toUpperCase()} />
          <div><h2 title={heading}>{heading}</h2><span className="visitor-status">{phase === 'Departure unconfirmed' ? 'Schedule ended · Checkout pending' : phase}</span></div>
        </header>
        {tenant ? <dl className="tenant-visitor-list__schedule">
          <div><dt>Visit date</dt><dd><time dateTime={row.visit_on}>{visitDateLabel.format(new Date(row.visit_on))}</time></dd></div>
          <div><dt>Arrival</dt><dd>{time(row.arrival_time)}</dd></div>
          <div><dt>Planned departure</dt><dd>{time(row.departure_time)}</dd></div>
        </dl> : <>
          <div className="visitor-register__date"><Icon name="calendar" /><time dateTime={row.visit_on}>{visitDateLabel.format(new Date(row.visit_on))}</time></div>
          <dl className="visitor-register__facts">
            <div><dt>Arrival</dt><dd>{time(row.arrival_time)}</dd></div>
            <div><dt>Planned departure</dt><dd>{time(row.departure_time)}</dd></div>
            <div><dt>Room</dt><dd>{row.room ? `Room ${row.room.room_number.replace(/^room\s+/i, '')}` : 'Unassigned'}{row.room?.floor_label && <small>{row.room.floor_label}</small>}</dd></div>
          </dl>
        </>}
        <div className="visitor-card__guests">
          <h3>{guests.length === 1 ? 'Visitor' : `Visitors (${guests.length})`}</h3>
          <ul>{guests.map((guest, index) => <li key={index}>{guest}</li>)}</ul>
        </div>
        {!tenant && row.purpose && <dl className="visitor-register__purpose"><dt>Visit purpose</dt><dd>{row.purpose}</dd></dl>}
        {tenant && (row.purpose || canCancel || canCheckOut) && <footer className="visitor-actions">
          {row.purpose && <p className="visitor-purpose"><span>Purpose</span>{row.purpose}</p>}
          {canCancel && <button className="button button--secondary" disabled={Boolean(busy)} onClick={() => void cancel(row.id)}>
            {busy === row.id ? 'Cancelling…' : 'Cancel visit'}
          </button>}
          {canCheckOut && <button className="button button--primary" disabled={Boolean(busy)} onClick={() => void confirmDeparture(row.id)}>Visitor has left</button>}
          {canExtend && <details><summary>Still here</summary>
            <form onSubmit={event => {
              event.preventDefault();
              void confirmDeparture(row.id, String(new FormData(event.currentTarget).get('until')));
            }}>
              <label>New departure time <input type="time" name="until" max="22:00" required /></label>
              <button className="button button--secondary" disabled={Boolean(busy)}>Extend visit</button>
            </form>
          </details>}
        </footer>}
      </article>;})}
      {!rows.length && !error && <EmptyState title="No visits to display" description={filter==='All' ? 'Planned visitors will appear here.' : 'No visits match this filter.'} icon="users" />}
    </section>}
    {count>25 && <div className="operational-pagination"><button disabled={page===1||loading} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {Math.ceil(count/25)}</span><button disabled={page*25>=count||loading} onClick={()=>setPage(page+1)}>Next</button></div>}
    {tenant && <VisitorFormPreview open={formOpen} onClose={()=>setFormOpen(false)} onSaved={()=>void load()} />}
  </div>;
}
