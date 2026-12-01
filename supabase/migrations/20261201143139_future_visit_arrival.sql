create or replace function mapsilip_private.prepare_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Let an already saved request reach the existing idempotency check.
  if exists (select 1 from public.planned_visits v
    where v.request_key = new.request_key and v.tenant_id = new.tenant_id) then
    return new;
  end if;
  if new.arrival_time is null or new.departure_time is null
    or new.arrival_time < time '09:00' or new.arrival_time >= new.departure_time
    or new.departure_time > time '22:00'
    or new.visit_on + new.arrival_time <= (statement_timestamp() at time zone 'Asia/Manila') then
    raise exception 'Choose a future arrival during visiting hours' using errcode = '22023';
  end if;
  select a.room_id into new.visit_room_id from public.room_assignments a
    where a.tenant_id = new.tenant_id and a.started_on <= new.visit_on
      and (a.ended_on is null or a.ended_on > new.visit_on)
    order by a.started_on desc, a.id desc limit 1;
  return new;
end;
$$;
