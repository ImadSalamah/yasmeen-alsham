begin;
create table public.farmers(
 id uuid primary key default gen_random_uuid(), full_name text not null check(length(trim(full_name)) between 2 and 180),
 phone text not null unique, location text not null default '' check(length(location)<=300), notes text not null default '' check(length(notes)<=5000), created_at timestamptz not null default now()
);
create function public.normalize_farmer_phone() returns trigger language plpgsql set search_path='' as $$
declare digits text;
begin
 digits:=regexp_replace(translate(new.phone,'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),'[[:space:]()-]','','g');
 digits:=regexp_replace(digits,'^00','+');
 if digits ~ '^0[25-9][0-9]{7,8}$' then digits:='+970'||substr(digits,2); end if;
 if digits ~ '^970[0-9]+$' then digits:='+'||digits; end if;
 if digits !~ '^[+]?[1-9][0-9]{5,14}$' then raise exception 'Invalid telephone number'; end if;
 new.phone:=digits; new.full_name:=trim(new.full_name); return new;
end $$;
create trigger normalize_farmer before insert or update on public.farmers for each row execute function public.normalize_farmer_phone();

create table public.orders(
 id uuid primary key, order_number bigint generated always as identity unique,
 farmer_id uuid not null references public.farmers, assigned_to uuid references public.profiles,
 status text not null default 'new' check(status in ('new','planned','planted','in_production','ready','delivered','cancelled')),
 planting_date date,ready_date date,delivery_date date not null,actual_delivery_date date,
 notes text not null default '' check(length(notes)<=5000),notified boolean not null default false,
 readiness_confirmed boolean not null default false, followup_note text not null default '' check(length(followup_note)<=5000),
 created_by uuid not null references public.profiles, created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(planting_date<=ready_date),check(planting_date<=delivery_date),check(ready_date<=delivery_date)
);
create index orders_farmer on public.orders(farmer_id);
create index orders_assignee on public.orders(assigned_to);
create index orders_schedule on public.orders(delivery_date,status);
create table public.order_items(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders,
 crop text not null check(length(trim(crop)) between 1 and 180),unit text not null default 'شتلة' check(length(trim(unit)) between 1 and 40),
 requested integer not null check(requested between 1 and 100000000),unit_price_minor bigint check(unit_price_minor between 0 and 1000000000),
 planted integer not null default 0 check(planted>=0),lost integer not null default 0 check(lost>=0),ready integer not null default 0 check(ready>=0),
 delivered integer not null default 0 check(delivered>=0 and delivered<=requested and delivered<=ready),
 check(ready::bigint+lost<=planted), unique(order_id,id)
);
create table public.deliveries(
 id uuid primary key,order_id uuid not null,item_id uuid not null,quantity integer not null check(quantity>0),delivery_date date not null,
 notes text not null default '' check(length(notes)<=5000),actor_id uuid not null references public.profiles,created_at timestamptz not null default now(),
 foreign key(order_id,item_id) references public.order_items(order_id,id)
);
create index deliveries_order on public.deliveries(order_id);
create table public.order_status_history(
 id bigint generated always as identity primary key,order_id uuid not null references public.orders,old_status text,new_status text not null,
 actor_id uuid not null references public.profiles,created_at timestamptz not null default now()
);
create index status_history_order on public.order_status_history(order_id,created_at);
create table public.audit_logs(
 id bigint generated always as identity primary key,order_id uuid references public.orders,actor_id uuid not null references public.profiles,
 action text not null,details jsonb not null default '{}',created_at timestamptz not null default now()
);
create index audit_order on public.audit_logs(order_id,created_at);
create function public.can_operate_order(p_order uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.orders where id=p_order and (public.staff_role() in ('admin','manager') or (public.staff_role()='staff' and assigned_to=auth.uid())))
$$;
create function public.can_view_order(p_order uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.staff_role()='finance' or public.can_operate_order(p_order)
$$;
create function public.can_view_farmer(p_farmer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.staff_role() in ('admin','finance','manager') or (public.staff_role()='staff' and exists(select 1 from public.orders where farmer_id=p_farmer and assigned_to=auth.uid()))
$$;
alter table public.farmers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.deliveries enable row level security;
alter table public.order_status_history enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.farmers,public.orders,public.order_items,public.deliveries,public.order_status_history,public.audit_logs from anon,authenticated,public;
grant select on public.farmers,public.orders,public.order_items,public.deliveries,public.order_status_history,public.audit_logs to authenticated;
grant insert(full_name,phone,location,notes),update(full_name,phone,location,notes) on public.farmers to authenticated;
create policy farmers_read on public.farmers for select to authenticated using(public.can_view_farmer(id));
create policy farmers_add on public.farmers for insert to authenticated with check(public.staff_role() in ('admin','manager'));
create policy farmers_edit on public.farmers for update to authenticated using(public.staff_role() in ('admin','manager')) with check(public.staff_role() in ('admin','manager'));
create policy orders_read on public.orders for select to authenticated using(public.can_view_order(id));
create policy items_read on public.order_items for select to authenticated using(public.can_view_order(order_id));
create policy deliveries_read on public.deliveries for select to authenticated using(public.can_view_order(order_id));
create policy order_history_read on public.order_status_history for select to authenticated using(public.can_view_order(order_id));
create policy audit_read on public.audit_logs for select to authenticated using(public.staff_role() in ('admin','manager') or public.can_operate_order(order_id));
create function public.audit_farmer_edit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_logs(actor_id,action,details) values(auth.uid(),'farmer.'||lower(tg_op),jsonb_build_object('farmer_id',new.id));return new;
end $$;
create trigger farmer_edit after insert or update on public.farmers for each row execute function public.audit_farmer_edit();
create function public.log_order_status() returns trigger language plpgsql security definer set search_path='' as $$
declare previous text;
begin
 if tg_op='UPDATE' then if old.status=new.status then return new; end if; previous:=old.status; end if;
 insert into public.order_status_history(order_id,old_status,new_status,actor_id) values(new.id,previous,new.status,auth.uid());
 insert into public.audit_logs(order_id,actor_id,action,details) values(new.id,auth.uid(),'order.status',jsonb_build_object('from',previous,'to',new.status));
 return new;
end $$;
create trigger order_status after insert or update of status on public.orders for each row execute function public.log_order_status();

create function public.create_order(p_order uuid,p_farmer uuid,p_planting date,p_ready date,p_delivery date,p_assigned uuid,p_notes text,p_items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.staff_role(),'') not in ('admin','manager') then raise insufficient_privilege; end if;
 if p_assigned is not null and not exists(select 1 from public.profiles where id=p_assigned and active and role in ('admin','manager','staff')) then raise exception 'Invalid assignee'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Items must be an array'; end if;
 if jsonb_array_length(p_items) not between 1 and 200 then raise exception 'Invalid item count'; end if;
 insert into public.orders(id,farmer_id,planting_date,ready_date,delivery_date,assigned_to,notes,created_by) values(p_order,p_farmer,p_planting,p_ready,p_delivery,p_assigned,coalesce(p_notes,''),auth.uid());
 insert into public.order_items(order_id,crop,unit,requested,unit_price_minor)
 select p_order,trim(i.crop),coalesce(nullif(trim(i.unit),''),'شتلة'),i.requested,i.unit_price_minor from jsonb_to_recordset(p_items) as i(crop text,unit text,requested integer,unit_price_minor bigint);
 return p_order;
end $$;
create function public.move_order(p_order uuid,p_from text,p_to text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_order for update;
 if not public.can_operate_order(p_order) then raise insufficient_privilege; end if;
 if o.status is distinct from p_from then raise exception 'Order has changed'; end if;
 if p_to='cancelled' and public.staff_role() in ('admin','manager') and o.status not in ('delivered','cancelled') and not exists(select 1 from public.deliveries where order_id=p_order) then null;
 elsif (o.status,p_to) in (('new','planned'),('planned','planted'),('planted','in_production'),('in_production','ready')) then
 if p_to='ready' and not exists(select 1 from public.order_items where order_id=p_order and ready>delivered) then raise exception 'Record ready quantity first'; end if;
 else raise exception 'Invalid transition'; end if;
 update public.orders set status=p_to,updated_at=now() where id=p_order;
end $$;
create function public.set_production(p_item uuid,p_planted integer,p_lost integer,p_ready integer) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; prior public.order_items;
begin
 select orders.* into o from public.orders join public.order_items i on orders.id=i.order_id where i.id=p_item for update of orders;
 if not public.can_operate_order(o.id) then raise insufficient_privilege; end if;
 if o.status in ('cancelled','delivered') then raise exception 'Order closed'; end if;
 select * into prior from public.order_items where id=p_item;
 update public.order_items set planted=p_planted,lost=p_lost,ready=p_ready where id=p_item;
 update public.orders set updated_at=now() where id=o.id;
 insert into public.audit_logs(order_id,actor_id,action,details) values(o.id,auth.uid(),'production.update',jsonb_build_object('item',p_item,'before',jsonb_build_array(prior.planted,prior.lost,prior.ready),'after',jsonb_build_array(p_planted,p_lost,p_ready)));
end $$;
create function public.record_delivery(p_id uuid,p_item uuid,p_quantity integer,p_date date,p_notes text) returns uuid language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select orders.* into o from public.orders join public.order_items i on orders.id=i.order_id where i.id=p_item for update of orders;
 if not public.can_operate_order(o.id) then raise insufficient_privilege; end if;
 if o.status not in ('ready','in_production') then raise exception 'Order not in delivery stage'; end if;
 if p_date>(now() at time zone 'Asia/Hebron')::date or p_date<o.planting_date then raise exception 'Invalid delivery date'; end if;
 insert into public.deliveries(id,order_id,item_id,quantity,delivery_date,notes,actor_id) values(p_id,o.id,p_item,p_quantity,p_date,coalesce(p_notes,''),auth.uid());
 update public.order_items set delivered=delivered+p_quantity where id=p_item;
 if not exists(select 1 from public.order_items where order_id=o.id and delivered<requested) then
 update public.orders set status='delivered',actual_delivery_date=(select max(delivery_date) from public.deliveries where order_id=o.id),updated_at=now() where id=o.id;
 else update public.orders set updated_at=now() where id=o.id; end if;
 insert into public.audit_logs(order_id,actor_id,action,details) values(o.id,auth.uid(),'delivery.record',jsonb_build_object('delivery',p_id,'quantity',p_quantity));
 return p_id;
end $$;
create function public.update_followup(p_order uuid,p_confirmed boolean,p_notified boolean,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_order for update;
 if not public.can_operate_order(p_order) then raise insufficient_privilege; end if;
 if o.status in ('cancelled','delivered') then raise exception 'Order closed'; end if;
 update public.orders set readiness_confirmed=p_confirmed,notified=p_notified,followup_note=coalesce(p_note,''),updated_at=now() where id=p_order;
 insert into public.audit_logs(order_id,actor_id,action,details) values(p_order,auth.uid(),'delivery.followup',jsonb_build_object('confirmed',p_confirmed,'notified',p_notified,'note',p_note));
end $$;
create function public.revise_order(p_order uuid,p_planting date,p_ready date,p_delivery date,p_assigned uuid,p_notes text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 if coalesce(public.staff_role(),'') not in ('admin','manager') then raise insufficient_privilege; end if;
 select * into strict o from public.orders where id=p_order for update;
 if o.status in ('cancelled','delivered') then raise exception 'Order closed'; end if;
 if p_assigned is not null and not exists(select 1 from public.profiles where id=p_assigned and active and role in ('manager','admin','staff')) then raise exception 'Invalid assignee'; end if;
 update public.orders set planting_date=p_planting,ready_date=p_ready,delivery_date=p_delivery,assigned_to=p_assigned,notes=coalesce(p_notes,''),updated_at=now(),notified=case when p_delivery<>o.delivery_date then false else notified end where id=p_order;
 insert into public.audit_logs(order_id,actor_id,action,details) values(p_order,auth.uid(),'order.revise',jsonb_build_object('old_delivery',o.delivery_date,'new_delivery',p_delivery,'old_assignee',o.assigned_to,'new_assignee',p_assigned));
end $$;
create function public.close_short_order(p_order uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; last_delivery date;
begin
 if coalesce(public.staff_role(),'') not in ('admin','manager') then raise insufficient_privilege; end if;
 select * into strict o from public.orders where id=p_order for update;
 if o.status not in ('ready','in_production') then raise exception 'Order unavailable for short closure'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 5000 then raise exception 'Document reason'; end if;
 select max(delivery_date) into last_delivery from public.deliveries where order_id=p_order;
 if last_delivery is null then raise exception 'At least one recorded delivery required'; end if;
 update public.orders set status='delivered',actual_delivery_date=last_delivery,updated_at=now() where id=p_order;
 insert into public.audit_logs(order_id,actor_id,action,details) values(p_order,auth.uid(),'order.short_closure',jsonb_build_object('reason',p_reason));
end $$;
do $permissions$
declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('can_operate_order','can_view_order','can_view_farmer','create_order','revise_order','close_short_order','move_order','set_production','record_delivery','update_followup','normalize_farmer_phone','audit_farmer_edit','log_order_status')
 loop
 execute format('revoke all on function %s from public,anon,authenticated',fn);
 if fn::text !~ '(normalize_farmer_phone|audit_farmer_edit|log_order_status)' then execute format('grant execute on function %s to authenticated',fn); end if;
 end loop;
end $permissions$;
commit;
