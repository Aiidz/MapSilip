import { Icon } from './Icon';
import { ProfilePhoto } from './ProfilePhoto';
import { visitPhase, visitTime as time, type Visit } from '../lib/visit-schedule';

const visitDateLabel = new Intl.DateTimeFormat('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function VisitorRegisterCard({ visit, now }: { visit: Visit; now: number }) {
  const heading = visit.requester_name || 'Tenant name unavailable';
  const guests = visit.visitor_name.split(' · ');
  const phase = visitPhase(visit, now);
  return <article className="visitor-card">
    <header>
      <ProfilePhoto className="visitor-avatar" userId={visit.tenant_id} fallback={heading[0].toUpperCase()} />
      <div><h2 title={heading}>{heading}</h2><span className="visitor-status">{phase === 'Departure unconfirmed' ? 'Schedule ended · Checkout pending' : phase}</span></div>
    </header>
    <div className="visitor-register__date"><Icon name="calendar" /><time dateTime={visit.visit_on}>{visitDateLabel.format(new Date(visit.visit_on))}</time></div>
    <dl className="visitor-register__facts">
      <div><dt>Arrival</dt><dd>{time(visit.arrival_time)}</dd></div>
      <div><dt>Planned departure</dt><dd>{time(visit.departure_time)}</dd></div>
      <div><dt>Room</dt><dd>{visit.room ? `Room ${visit.room.room_number.replace(/^room\s+/i, '')}` : 'Unassigned'}{visit.room?.floor_label && <small>{visit.room.floor_label}</small>}</dd></div>
    </dl>
    <div className="visitor-card__guests">
      <h3>{guests.length === 1 ? 'Visitor' : `Visitors (${guests.length})`}</h3>
      <ul>{guests.map((guest, index) => <li key={index}>{guest}</li>)}</ul>
    </div>
    {visit.purpose && <dl className="visitor-register__purpose"><dt>Visit purpose</dt><dd>{visit.purpose}</dd></dl>}
  </article>;
}
