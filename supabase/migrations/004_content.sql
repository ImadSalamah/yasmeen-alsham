create table public.site_content (
 id smallint primary key check (id=1), name text not null check(length(trim(name)) between 1 and 150),
 headline text not null check(length(trim(headline)) between 1 and 180), intro text not null check(length(intro)<=1200),
 about text not null check(length(about)<=4500),services_intro text not null check(length(services_intro)<=1200),
 address text not null check(length(trim(address)) between 1 and 250),landmark text not null check(length(landmark)<=250),
 phone text not null check(phone ~ '^[+]?[0-9]{7,15}$'),phone_alt text check(phone_alt ~ '^[+]?[0-9]{7,15}$'),
 whatsapp text not null check(whatsapp ~ '^[1-9][0-9]{6,14}$'),facebook text check(length(facebook)<=2048 and facebook ~ '^https://'),
 map_url text check(length(map_url)<=2048 and map_url ~ '^https://'),updated_at timestamptz not null default now()
);
insert into public.site_content(id,name,headline,intro,about,services_intro,address,landmark,phone,phone_alt,whatsapp,facebook)
values(1,'مشتل ياسمين الشام الزراعي','من أرض عقابا، نزرع معكم الغد','مشتل ومحل زراعي في عقابا يجمع إنتاج الأشتال ومستلزمات الزراعة والحدائق.',
'في عقابا بمحافظة طوباس، يجمع مشتل ياسمين الشام بين إنتاج الأشتال ومتجر المستلزمات الزراعية. نساعد المزارعين وأصحاب الحدائق في اختيار ما يلائم زراعتهم.',
'من إنتاج الأشتال وتطعيمها إلى تجهيز المزرعة واختيار نظام الري.','عنوان المشتل','','12025550101','12025550102','9712025550101','https://example.org');
create table public.products (
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 150),name_en text check(length(name_en)<=150),
 category text not null check(length(trim(category)) between 1 and 100),description text not null default '' check(length(description)<=2500),
 availability text not null default 'inquire' check(availability in ('available','seasonal','unavailable','inquire')),price_minor integer check(price_minor>=0),
 image_url text check(length(image_url)<=2048 and image_url ~ '^https://'),featured boolean not null default false,published boolean not null default false,
 updated_at timestamptz not null default now()
);
create index products_published_category on public.products(category) where published;
create table public.gallery (
 id uuid primary key default gen_random_uuid(), caption text not null check(length(trim(caption)) between 1 and 240),
 image_url text not null check(length(image_url)<=2048 and image_url ~ '^https://'),published boolean not null default false,updated_at timestamptz not null default now()
);
create function public.content_touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=clock_timestamp(); return new; end;
$$;
revoke all on function public.content_touch() from public,anon,authenticated;
create trigger content_touch before update on public.site_content for each row execute function public.content_touch();
create trigger products_touch before update on public.products for each row execute function public.content_touch();
create trigger gallery_touch before update on public.gallery for each row execute function public.content_touch();
alter table public.site_content enable row level security;
alter table public.products enable row level security;
alter table public.gallery enable row level security;
revoke all on public.site_content,public.products,public.gallery from public,anon,authenticated;
grant select on public.site_content,public.products,public.gallery to anon,authenticated;
grant update on public.site_content to authenticated;
grant insert,update on public.products,public.gallery to authenticated;
create policy content_read on public.site_content for select to anon,authenticated using(true);
create policy content_edit on public.site_content for update to authenticated using((select public.staff_role())='admin') with check((select public.staff_role())='admin');
create policy product_read on public.products for select to anon,authenticated using(published);
create policy gallery_read on public.gallery for select to anon,authenticated using(published);
create policy product_manage on public.products for all to authenticated using((select public.staff_role())='admin') with check((select public.staff_role())='admin');
create policy gallery_manage on public.gallery for all to authenticated using((select public.staff_role())='admin') with check((select public.staff_role())='admin');
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('public-media','public-media',true,6291456,array['image/jpeg','image/png','image/webp']);
create policy media_upload on storage.objects for insert to authenticated with check(bucket_id='public-media' and (select public.staff_role())='admin'
 and lower(storage.extension(name)) in ('jpg','jpeg','png','webp'));
