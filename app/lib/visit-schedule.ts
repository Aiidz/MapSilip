import type { BuildingRoom } from './building-map.mjs';

export type Visit = {
  id: string;
  visitor_name: string;
  requester_name?: string | null;
  tenant_id?: string;
  visit_on: string;
  arrival_time: string | null;
  departure_time: string | null;
  purpose: string;
  cancelled_at: string | null;
  departed_at: string | null;
  tracksDeparture: boolean;
  owned: boolean;
  room: BuildingRoom | null;
};

export function visitTime(time: string | null) {
  if (!time) return 'Unspecified';
  const [hour, minute] = time.split(':');
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`;
}

export function visitPhase(visit: Visit, now: number) {
  if (visit.cancelled_at) return 'Cancelled';
  if (visit.departed_at) return 'Departed';
  const instant = (time: string) => Date.parse(`${visit.visit_on}T${time}+08:00`);
  if (visit.departure_time && now >= instant(visit.departure_time)) {
    return visit.tracksDeparture ? 'Departure unconfirmed' : 'Schedule ended';
  }
  // Older records may only specify a day. An unknown time implies no attendance.
  if (!visit.departure_time && now >= instant('00:00:00') + 86_400_000) return 'Schedule ended';
  if (visit.arrival_time && now >= instant(visit.arrival_time)) return 'Scheduled now';
  return 'Planned';
}
