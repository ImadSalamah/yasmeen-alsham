-- Run with all four migrations applied in an isolated test database.
begin;
insert into auth.users(id,email) values
 ('e0000000-0000-4000-8000-000000000001','manager@example.invalid'),
 ('e0000000-0000-4000-8000-000000000002','assigned@example.invalid'),
 ('e0000000-0000-4000-8000-000000000003','other@example.invalid');
insert into public.profiles(id,display_name,role) values
 ('e0000000-0000-4000-8000-000000000001','Manager','manager'),
 ('e0000000-0000-4000-8000-000000000002','Assigned','staff'),
 ('e0000000-0000-4000-8000-000000000003','Other','staff');
set local role authenticated;
select set_config('request.jwt.claim.sub','e0000000-0000-4000-8000-000000000001',true);
insert into public.farmers(full_name,phone) values ('Test farmer','٠٥٩ ٠٠٠ ٠٠٠٠');
do $$begin
 begin
 insert into public.farmers(full_name,phone) values ('Duplicate','00970590000000');
 raise exception 'Duplicate phone accepted';
 exception when unique_violation then null; end;
end $$;
select public.create_order('e0000000-0000-4000-9000-000000000001',(select id from public.farmers where phone='+970590000000'),null,null,current_date,'e0000000-0000-4000-8000-000000000002','','[{"crop":"cucumber","requested":10,"unit_price_minor":99},{"crop":"tomato","requested":2}]');
select set_config('request.jwt.claim.sub','e0000000-0000-4000-8000-000000000003',true);
do $$begin
 if exists(select 1 from public.orders) or exists(select 1 from public.order_items) or exists(select 1 from public.farmers) then raise exception 'Unassigned reader exposed'; end if;
 begin
 perform public.move_order('e0000000-0000-4000-9000-000000000001','new','planned');raise exception 'Unassigned writer allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','e0000000-0000-4000-8000-000000000002',true);
do $$
declare o uuid:='e0000000-0000-4000-9000-000000000001'; cucumber uuid; tomato uuid; dt date:=(now() at time zone 'Asia/Hebron')::date;
begin
 if (select count(*) from public.farmers)<>1 then raise exception 'Assigned farmer invisible'; end if;
 select id into strict cucumber from public.order_items where order_id=o and crop='cucumber';
 select id into strict tomato from public.order_items where order_id=o and crop='tomato';
 perform public.move_order(o,'new','planned');
 perform public.move_order(o,'planned','planted');
 perform public.move_order(o,'planted','in_production');
 perform public.set_production(cucumber,12,2,10);
 perform public.set_production(tomato,3,1,2);
 begin
 perform public.set_production(cucumber,12,3,10);raise exception 'Loss invariant failed';
 exception when check_violation then null; end;
 perform public.move_order(o,'in_production','ready');
 perform public.record_delivery('e0000000-0000-4000-a000-000000000001',cucumber,6,dt,'partial');
 begin
 perform public.record_delivery('e0000000-0000-4000-a000-000000000001',cucumber,6,dt,'partial');raise exception 'Duplicate accepted';
 exception when unique_violation then null; end;
 begin
 perform public.record_delivery('e0000000-0000-4000-a000-000000000002',cucumber,5,dt,'too many');raise exception 'Overdelivery accepted';
 exception when check_violation then null; end;
 if (select count(*) from public.deliveries where order_id=o)<>1 then raise exception 'Failed delivery wrote data'; end if;
 perform public.record_delivery('e0000000-0000-4000-a000-000000000002',cucumber,4,dt,'remaining');
 if (select status from public.orders where id=o)<>'ready' then raise exception 'Incomplete order closed'; end if;
 perform public.record_delivery('e0000000-0000-4000-a000-000000000003',tomato,2,dt,'remaining');
 if (select status from public.orders where id=o)<>'delivered' then raise exception 'Complete order still open'; end if;
 if (select count(*) from public.order_status_history where order_id=o)<>6 then raise exception 'Status history incomplete'; end if;
end $$;
rollback;
