begin;
create table mapsilip_private.dorm_rules (
  singleton boolean primary key default true check (singleton),
  opens time not null default '09:00',
  closes time not null default '22:00',
  days smallint[] not null default array[1,2,3,4,5,6,7]::smallint[],
  closed date[] not null default '{}',
  notes jsonb not null default '{}',
  contacts jsonb not null default '{}',
  published_by uuid,
  check (closes > opens and closes < time '24:00'
    and extract(second from opens) = 0 and extract(second from closes) = 0),
  check (cardinality(days) between 1 and 7 and array_position(days, null) is null
    and days <@ array[1,2,3,4,5,6,7]::smallint[]),
  check (cardinality(closed) <= 366 and array_position(closed, null) is null),
  check (jsonb_typeof(notes) = 'object' and length(notes::text) <= 6000),
  check (jsonb_typeof(contacts) = 'object' and length(contacts::text) <= 500)
);
alter table mapsilip_private.dorm_rules enable row level security;
insert into mapsilip_private.dorm_rules (contacts) values
  ('{"Police Station":"4151217","Fire Station":"4604827","Barangay Hall":"09971997113"}');

create function mapsilip_private.read_dorm_rules() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare guide mapsilip_private.dorm_rules%rowtype; contact jsonb;
begin
  if mapsilip_private.operational_role() not in ('owner','tenant') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into strict guide from mapsilip_private.dorm_rules;
  select jsonb_build_object('name', p.display_name, 'phone', p.phone) into contact
  from public.staff_profiles p join mapsilip_private.accounts a on a.user_id = p.user_id
  where a.role = 'owner' and a.status = 'active' and nullif(btrim(p.phone), '') is not null
    and (guide.published_by is null or p.user_id = guide.published_by)
  order by p.user_id limit 1;
  return jsonb_build_object('opens', left(guide.opens::text,5), 'closes', left(guide.closes::text,5),
    'days',guide.days,'closed',guide.closed,'notes',guide.notes,'contacts',guide.contacts,'owner',contact);
end;
$$;

create function mapsilip_private.save_dorm_rules(p_opens time, p_closes time, p_days smallint[], p_closed date[],
  p_notes jsonb, p_contacts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if mapsilip_private.operational_role() is distinct from 'owner' then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if jsonb_typeof(p_notes) is distinct from 'object' or jsonb_typeof(p_contacts) is distinct from 'object' then
    raise exception 'Invalid guide fields' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(p_notes) entry
      where entry.key not in ('visitors','rent','maintenance','concerns','contract')
        or jsonb_typeof(entry.value) <> 'string' or length(entry.value #>> '{}') > 500)
    or exists (select 1 from jsonb_each(p_contacts) entry
      where entry.key not in ('Police Station','Fire Station','Barangay Hall')
        or jsonb_typeof(entry.value) <> 'string' or length(entry.value #>> '{}') > 30
        or ((entry.value #>> '{}') <> ''
          and ((entry.value #>> '{}') !~ '^[+()0-9[:space:]-]+$'
            or length(regexp_replace(entry.value #>> '{}', '[^0-9]', '', 'g')) not between 7 and 15)))
  then
    raise exception 'Invalid guide fields' using errcode = '22023';
  end if;
  perform 1 from mapsilip_private.dorm_rules for update;
  if exists (
    select 1 from public.planned_visits v
    where v.cancelled_at is null and v.departed_at is null
      and v.visit_on + v.arrival_time > (statement_timestamp() at time zone 'Asia/Manila')
      and (v.arrival_time < p_opens or v.departure_time > p_closes
        or not extract(isodow from v.visit_on) = any(p_days) or v.visit_on = any(p_closed))
  ) then
    raise exception 'Upcoming visits conflict with this schedule' using errcode = 'P0001';
  end if;
  update mapsilip_private.dorm_rules set opens = p_opens, closes = p_closes, days = array(select distinct day from unnest(p_days) as day order by day),
    closed = p_closed, notes = p_notes, contacts = p_contacts, published_by = auth.uid();
end;
$$;

create function public.mapsilip_read_dorm_rules() returns jsonb
language sql security invoker set search_path = '' as $$
  select mapsilip_private.read_dorm_rules();
$$;
create function public.mapsilip_save_dorm_rules(p_opens time, p_closes time, p_days smallint[], p_closed date[],
  p_notes jsonb, p_contacts jsonb) returns void
language sql security invoker set search_path = '' as $$
  select mapsilip_private.save_dorm_rules(p_opens,p_closes,p_days,p_closed,p_notes,p_contacts);
$$;
revoke all on function mapsilip_private.read_dorm_rules(), public.mapsilip_read_dorm_rules(),
  mapsilip_private.save_dorm_rules(time,time,smallint[],date[],jsonb,jsonb),
  public.mapsilip_save_dorm_rules(time,time,smallint[],date[],jsonb,jsonb) from public,anon;
grant execute on function mapsilip_private.read_dorm_rules(), public.mapsilip_read_dorm_rules(),
  mapsilip_private.save_dorm_rules(time,time,smallint[],date[],jsonb,jsonb),
  public.mapsilip_save_dorm_rules(time,time,smallint[],date[],jsonb,jsonb) to authenticated;

create or replace function mapsilip_private.prepare_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare guide mapsilip_private.dorm_rules%rowtype;
begin
  -- Let an already saved request reach the existing idempotency check.
  if exists (select 1 from public.planned_visits v
    where v.request_key = new.request_key and v.tenant_id = new.tenant_id) then
    return new;
  end if;
  select * into strict guide from mapsilip_private.dorm_rules for share;
  if not extract(isodow from new.visit_on) = any(guide.days) or new.visit_on = any(guide.closed)
    or new.arrival_time is null or new.departure_time is null
    or new.arrival_time < guide.opens or new.arrival_time >= new.departure_time
    or new.departure_time > guide.closes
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

create or replace function mapsilip_private.update_visit_departure(p_id uuid,p_until time) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare local_now timestamp := statement_timestamp() at time zone 'Asia/Manila';
  guide mapsilip_private.dorm_rules%rowtype;
begin
  if mapsilip_private.operational_role() is distinct from 'tenant' then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into strict guide from mapsilip_private.dorm_rules for share;
  update public.planned_visits
    set departed_at = case when p_until is null then now() end,
        departure_time = coalesce(p_until,departure_time)
    where id = p_id and tenant_id = auth.uid() and cancelled_at is null
      and departed_at is null and visit_on + arrival_time <= local_now
      and (p_until is null or (visit_on = local_now::date and extract(isodow from visit_on) = any(guide.days)
        and not visit_on = any(guide.closed) and local_now::time < guide.closes
        and p_until > greatest(departure_time,local_now::time) and p_until <= guide.closes));
  if not found then raise exception 'Visit cannot be updated' using errcode = '22023'; end if;
  return jsonb_build_object('state','saved','id',p_id);
end;
$$;

create or replace function mapsilip_private.send_visit_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare local_now timestamp := statement_timestamp() at time zone 'Asia/Manila';
begin
  insert into public.notifications(recipient_id,title,body,href,event_key)
    select v.tenant_id,'Confirm visitor departure', 'Has ' || v.visitor_name || ' left?',
      '/tenant/visitors?visit=' || v.id, 'visit:' || v.id || ':departure:' || v.departure_time
    from public.planned_visits v
    where v.visit_on = local_now::date and v.visit_on + v.departure_time <= local_now
      and v.cancelled_at is null and v.departed_at is null
    on conflict (event_key) do nothing;

  if local_now::time >= (select closes from mapsilip_private.dorm_rules) then
    insert into public.notifications(recipient_id,title,body,href,event_key)
      select a.user_id,'Visitor curfew report','Departure unconfirmed for ' || report.rooms || '.',
        '/management/visitors', 'visit:curfew:' || local_now::date || ':' || a.user_id
      from mapsilip_private.accounts a
      cross join lateral (
        select string_agg(distinct coalesce('Room ' || r.room_number,'Unassigned room'), ', ') as rooms
        from public.planned_visits v left join public.rooms r on r.id = v.visit_room_id
        where v.visit_on = local_now::date and v.arrival_time <= local_now::time
          and v.cancelled_at is null and v.departed_at is null
      ) report
      where a.role = 'owner' and a.status = 'active' and report.rooms is not null
      on conflict (event_key) do nothing;
  end if;
end;
$$;

commit;
