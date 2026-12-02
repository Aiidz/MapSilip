begin;

create function mapsilip_private.require_earlier_rent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1
    from submitted_payments payment
    join public.invoices bill on bill.id = payment.invoice_id
    join public.invoices earlier on earlier.tenant_id = bill.tenant_id
      and earlier.currency = bill.currency and earlier.coverage_start < bill.coverage_start
    where payment.status in ('pending', 'approved')
      and not exists (
        select 1 from submitted_payments included
        where included.invoice_id = earlier.id and included.status in ('pending', 'approved')
      )
      and coalesce((select sum(p.amount) from public.payments p
                    where p.invoice_id = earlier.id and p.status = 'approved'), 0) < earlier.amount
  ) then
    raise exception 'Include earlier unpaid rent or wait for its verification.' using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke all on function mapsilip_private.require_earlier_rent() from public, anon, authenticated;
create trigger require_earlier_rent after insert on public.payments
referencing new table as submitted_payments
for each statement execute function mapsilip_private.require_earlier_rent();

update public.room_assignments
set contract_end_on = (date_trunc('month', started_on + interval '6 months' - interval '1 day')
                       + interval '1 month - 1 day')::date
where ended_on is null and contract_end_on is null;

commit;
