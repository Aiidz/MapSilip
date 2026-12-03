create function mapsilip_private.link_missing_tenant_contract(p_assignment uuid, p_attachment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare current_attachment uuid;
begin
  if mapsilip_private.operational_role() is distinct from 'owner' then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select contract_attachment_id into current_attachment
  from public.room_assignments
  where id = p_assignment and ended_on is null
  for update;
  if not found then
    raise exception 'Active assignment required' using errcode = '22023';
  end if;
  if current_attachment = p_attachment then return; end if;
  if current_attachment is not null then
    raise exception 'Contract already linked' using errcode = '23505';
  end if;

  perform 1 from public.attachments a
  where a.id = p_attachment and a.uploader_id = auth.uid()
    and a.purpose = 'contract' and a.discarded_at is null
    and a.lifecycle_status = 'active' and a.upload_state in ('unknown', 'uploaded')
    and a.bucket_name = 'mapsilip_evidence'
    and exists (select 1 from storage.objects o where o.bucket_id = a.bucket_name and o.name = a.path)
  for update;
  if not found then
    raise exception 'Contract upload unavailable' using errcode = '22023';
  end if;

  update public.room_assignments set contract_attachment_id = p_attachment
  where id = p_assignment;
end;
$$;

create function public.mapsilip_link_missing_tenant_contract(p_assignment uuid, p_attachment uuid)
returns void language sql security invoker set search_path = '' as $$
  select mapsilip_private.link_missing_tenant_contract(p_assignment, p_attachment);
$$;

revoke all on function mapsilip_private.link_missing_tenant_contract(uuid, uuid),
  public.mapsilip_link_missing_tenant_contract(uuid, uuid) from public, anon;
grant execute on function mapsilip_private.link_missing_tenant_contract(uuid, uuid),
  public.mapsilip_link_missing_tenant_contract(uuid, uuid) to authenticated;
