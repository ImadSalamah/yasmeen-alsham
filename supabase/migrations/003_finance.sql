begin;
create table public.finance_settings (
  singleton boolean primary key default true check(singleton),
  currency text not null default 'ILS' check(currency ~ '^[A-Z]{3}$')
);
insert into public.finance_settings default values;
create table public.payments (
  id uuid primary key,farmer_id uuid not null references public.farmers,order_id uuid references public.orders,
  amount_minor bigint not null check(amount_minor between 1 and 999999999999),
  paid_on date not null, method text not null check(method in ('cash','transfer','check','other')),
  notes text not null default '' check(length(notes)<=2000),recorded_by uuid not null references auth.users,
  recorded_at timestamptz not null default now(),voided_at timestamptz,voided_by uuid references auth.users,void_reason text,
  check ((voided_at is null and voided_by is null and void_reason is null) or
         (voided_at is not null and voided_by is not null and nullif(trim(void_reason),'') is not null))
);
create table public.checks (
 payment_id uuid primary key references public.payments,check_number text not null check(length(trim(check_number)) between 1 and 100),
 bank text not null check(length(bank)<=160),issued_on date not null,due_on date not null check(due_on>=issued_on),
 status text not null check(status in ('received','deposited','cleared','bounced','cancelled'))
);
create table public.finance_events (
 id bigint generated always as identity primary key,payment_id uuid not null references public.payments,
 action text not null,previous_status text,new_status text,reason text,actor uuid not null references auth.users,at timestamptz not null default now()
);
create index payments_order_idx on public.payments(order_id);
create index payments_farmer_idx on public.payments(farmer_id,paid_on);
create index checks_due_idx on public.checks(due_on) where status in ('received','deposited');
create index finance_events_payment_idx on public.finance_events(payment_id,id);
do $$ declare t text; begin
 foreach t in array array['finance_settings','payments','checks','finance_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy finance_read on public.%I for select to authenticated using(public.staff_role() in (''admin'',''finance''))',t);
 end loop;
end $$;
create function public.finance_record(p_id uuid,p_farmer uuid,p_order uuid,p_amount bigint,p_date date,p_method text,p_notes text,p_check_number text,p_bank text,p_issued date,p_due date)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.staff_role(),'') not in ('admin','finance') then raise exception 'permission denied' using errcode='42501'; end if;
 if p_date>(now() at time zone 'Asia/Hebron')::date then raise exception 'future receipt'; end if;
 if p_order is not null and not exists(select 1 from public.orders where id=p_order and farmer_id=p_farmer and status<>'cancelled' for share) then raise exception 'invalid order/farmer'; end if;
 insert into public.payments(id,farmer_id,order_id,amount_minor,paid_on,method,notes,recorded_by)
 values(p_id,p_farmer,p_order,p_amount,p_date,p_method,coalesce(p_notes,''),auth.uid());
 if p_method='check' then insert into public.checks values(p_id,trim(p_check_number),coalesce(p_bank,''),p_issued,p_due,'received'); end if;
 insert into public.finance_events(payment_id,action,new_status,actor) values(p_id,'recorded',case when p_method='check' then 'received' end,auth.uid());
 return p_id;
end $$;
create function public.finance_update_check(p_id uuid,p_expected text,p_next text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$ declare cur text; begin
 if coalesce(public.staff_role(),'') not in ('admin','finance') then raise exception 'permission denied' using errcode='42501'; end if;
 perform 1 from public.payments where id=p_id and voided_at is null for update;
 if not found then raise exception 'payment unavailable'; end if;
 select status into strict cur from public.checks where payment_id=p_id for update;
 if cur is distinct from p_expected then raise exception 'status changed; reload'; end if;
 if not coalesce((cur in ('received','deposited') and p_next in ('cleared','bounced','cancelled')) or (cur in ('received','bounced') and p_next='deposited'),false) then raise exception 'invalid transition'; end if;
 if length(coalesce(p_reason,''))>2000 or (p_next in ('bounced','cancelled') and nullif(trim(p_reason),'') is null) then raise exception 'invalid reason'; end if;
 update public.checks set status=p_next where payment_id=p_id;
 insert into public.finance_events(payment_id,action,previous_status,new_status,reason,actor) values(p_id,'check_status',cur,p_next,p_reason,auth.uid());
end $$;
create function public.finance_void(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.staff_role(),'')<>'admin' then raise exception 'permission denied' using errcode='42501'; end if;
 if nullif(trim(p_reason),'') is null or length(p_reason)>2000 then raise exception 'reason required'; end if;
 update public.payments set voided_at=now(),voided_by=auth.uid(),void_reason=p_reason where id=p_id and voided_at is null;
 if not found then raise exception 'payment unavailable'; end if;
 insert into public.finance_events(payment_id,action,reason,actor) values(p_id,'voided',p_reason,auth.uid());
end $$;
create view public.finance_payment_register with(security_invoker=true) as
 select p.*,c.check_number,c.bank,c.issued_on as check_issued,c.due_on as check_due,c.status as check_status,
 case when p.voided_at is null and (p.method<>'check' or c.status='cleared') then p.amount_minor else 0 end as collected_minor,
 case when p.voided_at is null and c.status in ('received','deposited') then p.amount_minor else 0 end as pending_minor
 from public.payments p left join public.checks c on c.payment_id=p.id;
create view public.finance_order_balances with(security_invoker=true) as
with costs as (select order_id,case when count(*)=count(unit_price_minor) then sum(requested::numeric*unit_price_minor) end total from public.order_items group by order_id),
receipts as (select order_id,sum(collected_minor) collected,sum(pending_minor) pending from public.finance_payment_register group by order_id),
amounts as (select o.id order_id,o.order_number,o.farmer_id,o.status order_status,case when o.status='cancelled' then 0::numeric else c.total end total,coalesce(r.collected,0) collected,coalesce(r.pending,0) pending
from public.orders o left join costs c on c.order_id=o.id left join receipts r on r.order_id=o.id where public.staff_role() in ('admin','finance'))
select order_id,order_number,farmer_id,order_status,total::text total_minor,collected::text received_minor,pending::text pending_minor,(total-collected)::text balance_minor,
case when total is null then 'unpriced' when total<collected then 'credit' when total=collected then 'paid' when collected=0 then 'unpaid' else 'partial' end payment_status from amounts;
revoke all on public.finance_payment_register,public.finance_order_balances from public,anon,authenticated;
grant select on public.finance_payment_register,public.finance_order_balances to authenticated;
revoke all on function public.finance_record(uuid,uuid,uuid,bigint,date,text,text,text,text,date,date),public.finance_update_check(uuid,text,text,text),public.finance_void(uuid,text) from public,anon,authenticated;
grant execute on function public.finance_record(uuid,uuid,uuid,bigint,date,text,text,text,text,date,date),public.finance_update_check(uuid,text,text,text),public.finance_void(uuid,text) to authenticated;
commit;
