begin;

create function mapsilip_private.visit_requester_names(visit_ids uuid[])
returns table (visit_id uuid, requester_name text)
language sql stable security definer set search_path = ''
as $$
  select v.id, p.display_name
  from public.planned_visits v
  join public.tenant_profiles p on p.user_id = v.tenant_id
  where v.id = any(visit_ids)
    and (
      mapsilip_private.operational_role() = 'owner'
      or (mapsilip_private.tenant_active() and v.tenant_id = auth.uid())
      or mapsilip_private.can_view_room_visit(v.visit_room_id, v.visit_on)
    );
$$;

create function public.mapsilip_visit_requester_names(visit_ids uuid[])
returns table (visit_id uuid, requester_name text)
language sql stable security invoker set search_path = ''
as $$ select * from mapsilip_private.visit_requester_names(visit_ids); $$;

revoke all on function mapsilip_private.visit_requester_names(uuid[]), public.mapsilip_visit_requester_names(uuid[]) from public, anon;
grant execute on function mapsilip_private.visit_requester_names(uuid[]), public.mapsilip_visit_requester_names(uuid[]) to authenticated;


create function mapsilip_private.can_view_visit_planner_photo(planner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.planned_visits v
    where v.tenant_id = planner
      and mapsilip_private.can_view_room_visit(v.visit_room_id, v.visit_on)
  );
$$;
revoke all on function mapsilip_private.can_view_visit_planner_photo(uuid) from public, anon;
grant execute on function mapsilip_private.can_view_visit_planner_photo(uuid) to authenticated;

create policy attachments_visit_planner_profile_read on public.attachments for select to authenticated
using (purpose = 'profile' and mapsilip_private.can_view_visit_planner_photo(uploader_id));

create policy visit_planner_profile_download on storage.objects for select to authenticated
using (bucket_id = 'mapsilip_evidence'
  and storage.allow_any_operation(array['object.get_authenticated_info','object.get_authenticated']::text[])
  and exists (select 1 from public.attachments a
    where a.path = objects.name and a.purpose = 'profile'
      and a.mime_type in ('image/jpeg','image/png')
      and mapsilip_private.can_view_visit_planner_photo(a.uploader_id)));

commit;
