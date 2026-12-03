begin;

create function mapsilip_private.pending_contract_renewals() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if mapsilip_private.operational_role() is distinct from 'owner' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id,
      'tenant_id', a.tenant_id,
      'room_id', a.room_id,
      'contract_end_on', r.contract_end_on,
      'requested_on', (r.requested_at at time zone 'Asia/Manila')::date
    ) order by r.requested_at desc, a.id), '[]'::jsonb)
    from mapsilip_private.contract_renewal_requests r
    join public.room_assignments a on a.id = r.assignment_id
      and a.contract_end_on = r.contract_end_on and a.ended_on is null
    join public.tenant_profiles t on t.user_id = a.tenant_id and t.status = 'active'
  );
end;
$$;

create function public.mapsilip_pending_contract_renewals() returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select mapsilip_private.pending_contract_renewals();
$$;

revoke all on function mapsilip_private.pending_contract_renewals(),
  public.mapsilip_pending_contract_renewals() from public, anon, authenticated, service_role;
grant execute on function mapsilip_private.pending_contract_renewals(),
  public.mapsilip_pending_contract_renewals() to authenticated;

commit;
