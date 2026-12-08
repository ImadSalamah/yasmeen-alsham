-- Transactional test fixtures. Isolated Supabase test database only.
begin;
insert into auth.users(id) values ('55555555-0000-4000-8000-000000000001'),('55555555-0000-4000-8000-000000000002');
insert into public.profiles(id,display_name,role) values ('55555555-0000-4000-8000-000000000001','Finance test','finance'),('55555555-0000-4000-8000-000000000002','Staff test','staff');
select set_config('request.jwt.claim.sub','55555555-0000-4000-8000-000000000001',true);
insert into public.farmers(id,full_name,phone) values ('55555555-0000-4000-8000-000000000003','Test Farmer','+11155501001');
insert into public.orders(id,farmer_id,created_by,delivery_date) values('55555555-0000-4000-8000-000000000004','55555555-0000-4000-8000-000000000003','55555555-0000-4000-8000-000000000001',current_date);
insert into public.order_items(order_id,crop,requested,unit_price_minor) values('55555555-0000-4000-8000-000000000004','Test crop',100,123);
set local role authenticated;
select set_config('request.jwt.claim.sub','55555555-0000-4000-8000-000000000001',true);
do $$ declare
 oid uuid:='55555555-0000-4000-8000-000000000004';fid uuid:='55555555-0000-4000-8000-000000000003';
 pid uuid:=gen_random_uuid();cid uuid:=gen_random_uuid();b record;
begin
 perform public.finance_record(pid,fid,oid,1000,current_date-1,'cash','',null,null,null,null);
 perform public.finance_record(cid,fid,oid,2300,current_date-1,'check','','TEST-1','',current_date-1,current_date);
 select * into strict b from public.finance_order_balances where order_id=oid;
 if b.total_minor<>'12300' or b.received_minor<>'1000' or b.pending_minor<>'2300' or b.balance_minor<>'11300' or b.payment_status<>'partial' then raise exception 'incorrect pending balance'; end if;
 perform public.finance_update_check(cid,'received','deposited','');
 perform public.finance_update_check(cid,'deposited','bounced','test bounce');
 select * into strict b from public.finance_order_balances where order_id=oid;
 if b.pending_minor<>'0' or b.balance_minor<>'11300' then raise exception 'bounced check counted'; end if;
 perform public.finance_update_check(cid,'bounced','deposited','resubmit');
 perform public.finance_update_check(cid,'deposited','cleared','');
 select * into strict b from public.finance_order_balances where order_id=oid;
 if b.received_minor<>'3300' or b.balance_minor<>'9000' then raise exception 'incorrect cleared balance'; end if;
 begin perform public.finance_void(cid,'not an admin');raise exception 'finance role void allowed';exception when insufficient_privilege then null;end;
 begin delete from public.payments where id=pid;raise exception 'payment deletion allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','55555555-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.payments) or exists(select 1 from public.finance_order_balances) then raise exception 'staff finance read allowed';end if;
 begin perform public.finance_record(null,null,null,null,null,null,null,null,null,null,null);raise exception 'staff finance write allowed';exception when insufficient_privilege then null;end;
end $$;
set local role anon;
do $$ begin
 begin perform 1 from public.payments;raise exception 'anonymous read allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
