begin;

alter table public.maintenance_requests add column if not exists followed_up_at timestamptz;
alter table public.concerns add column if not exists followed_up_at timestamptz;

create function mapsilip_private.follow_up_request(p_kind text, p_id uuid)
returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous_follow_up timestamptz;
  sent_at timestamptz := statement_timestamp();
  destination text;
  subject text;
begin
  if actor is null or mapsilip_private.operational_role() is distinct from 'tenant' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_kind = 'maintenance' then
    select followed_up_at, '/management/maintenance?roomId=' || room_id
      into previous_follow_up, destination
    from public.maintenance_requests
    where id = p_id and tenant_id = actor and status = 'pending'
      and nullif(btrim(staff_response), '') is null
    for update;
    subject := 'Maintenance request';
  elsif p_kind = 'concerns' then
    select followed_up_at, '/management/concerns?recordId=' || id
      into previous_follow_up, destination
    from public.concerns
    where id = p_id and tenant_id = actor and status = 'pending'
      and nullif(btrim(owner_response), '') is null
    for update;
    subject := 'Concern or suggestion';
  else
    raise exception 'invalid request type' using errcode = '22023';
  end if;

  if not found then raise exception 'request unavailable' using errcode = 'P0002'; end if;
  if previous_follow_up > sent_at - interval '24 hours' then return previous_follow_up; end if;

  insert into public.notifications(recipient_id, title, body, href, event_key)
  select a.user_id, subject || ' follow-up', 'A tenant asked for an update on an unanswered request.',
    coalesce(destination, '/management/maintenance?view=list'),
    case p_kind when 'maintenance' then 'maintenance:' else 'concern:' end ||
      p_id || ':follow-up:' || extract(epoch from sent_at) || ':' || a.user_id
  from mapsilip_private.accounts a
  where a.role = 'owner' and a.status = 'active';
  if not found then raise exception 'owner unavailable' using errcode = 'P0002'; end if;

  if p_kind = 'maintenance' then
    update public.maintenance_requests set followed_up_at = sent_at where id = p_id;
  else
    update public.concerns set followed_up_at = sent_at where id = p_id;
  end if;
  return sent_at;
end;
$$;

create function public.mapsilip_follow_up_request(p_kind text, p_id uuid)
returns timestamptz
language sql volatile security invoker set search_path = '' as $$
  select mapsilip_private.follow_up_request(p_kind, p_id);
$$;

revoke all on function mapsilip_private.follow_up_request(text, uuid),
  public.mapsilip_follow_up_request(text, uuid) from public, anon, authenticated, service_role;
grant execute on function mapsilip_private.follow_up_request(text, uuid),
  public.mapsilip_follow_up_request(text, uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
