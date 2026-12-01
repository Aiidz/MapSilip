create sequence public.tenant_reference_seq as bigint;

alter table public.tenant_profiles add column tenant_reference text;
grant select (tenant_reference) on public.tenant_profiles to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'mapsilip_backup_source_login') then
    grant select (tenant_reference) on public.tenant_profiles to mapsilip_backup_source_login;
  end if;
end;
$$;

with assigned as materialized (
  select user_id, nextval('public.tenant_reference_seq') as number
  from public.tenant_profiles order by created_at, user_id
)
update public.tenant_profiles as tenant
set tenant_reference = 'TEN-' || to_char(coalesce(tenant.created_at, now()) at time zone 'Asia/Manila', 'YYYY') || '-' ||
  case when assigned.number < 1000000 then lpad(assigned.number::text, 6, '0') else assigned.number::text end
from assigned where assigned.user_id = tenant.user_id;

alter table public.tenant_profiles alter column tenant_reference set not null;
alter table public.tenant_profiles add constraint tenant_profiles_tenant_reference_key unique (tenant_reference);

create function public.assign_tenant_reference() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sequence_value bigint;
begin
  if tg_op = 'UPDATE' then
    if new.tenant_reference is distinct from old.tenant_reference then
      raise exception 'Tenant reference cannot be changed';
    end if;
    return new;
  end if;
  sequence_value := nextval('public.tenant_reference_seq'::regclass);
  new.tenant_reference := 'TEN-' || to_char(coalesce(new.created_at, now()) at time zone 'Asia/Manila', 'YYYY') || '-' ||
    case when sequence_value < 1000000 then lpad(sequence_value::text, 6, '0') else sequence_value::text end;
  return new;
end;
$$;
revoke all on function public.assign_tenant_reference() from public;
create trigger tenant_reference_before_write before insert or update on public.tenant_profiles
for each row execute function public.assign_tenant_reference();
