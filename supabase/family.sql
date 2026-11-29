-- مشاركة العائلة (الصقه كامل في SQL Editor واضغط Run)
-- العائلة = مجموعة حسابات. الضمان المشترك (household_id) يشوفه ويعدّله كل الأعضاء.

-- 1) العائلات والأعضاء (كل مستخدم في عائلة وحدة بس)
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  owner_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at  timestamptz not null default now()
);
create table if not exists public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  display_name text,
  role         text not null default 'member' check (role in ('owner', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id)
);

-- عائلات المستخدم الحالي (security definer عشان ما تصير حلقة في الصلاحيات)
create or replace function public.my_household_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$ select household_id from public.household_members where user_id = auth.uid() $$;
revoke all on function public.my_household_ids() from public, anon;
grant execute on function public.my_household_ids() to authenticated;

alter table public.households enable row level security;
drop policy if exists "see my household" on public.households;
create policy "see my household" on public.households for select using (id in (select public.my_household_ids()));
drop policy if exists "owner renames" on public.households;
create policy "owner renames" on public.households for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

alter table public.household_members enable row level security;
drop policy if exists "see family members" on public.household_members;
create policy "see family members" on public.household_members for select using (household_id in (select public.my_household_ids()));
drop policy if exists "leave or remove" on public.household_members;
create policy "leave or remove" on public.household_members for delete
  using (user_id = auth.uid() or household_id in (select id from public.households where owner_id = auth.uid()));

grant select, update on public.households to authenticated;
grant select, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.households, public.household_members to service_role;

-- 2) إنشاء / انضمام / كود جديد / مغادرة
create or replace function public.create_household(p_name text)
returns public.households language plpgsql security definer set search_path = ''
as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then raise exception 'already_in_household'; end if;
  insert into public.households (name, owner_id) values (trim(p_name), auth.uid()) returning * into h;
  insert into public.household_members (household_id, user_id, display_name, role) values (h.id, auth.uid(), auth.jwt() ->> 'email', 'owner');
  return h;
end;
$$;

create or replace function public.join_household(p_code text)
returns public.households language plpgsql security definer set search_path = ''
as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then raise exception 'already_in_household'; end if;
  select * into h from public.households where invite_code = upper(trim(p_code));
  if h.id is null then raise exception 'invalid_code'; end if;
  if (select count(*) from public.household_members where household_id = h.id) >= 20 then raise exception 'household_full'; end if;
  insert into public.household_members (household_id, user_id, display_name) values (h.id, auth.uid(), auth.jwt() ->> 'email');
  return h;
end;
$$;

create or replace function public.regenerate_invite_code()
returns text language plpgsql security definer set search_path = ''
as $$
declare code text;
begin
  update public.households set invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    where owner_id = auth.uid() returning invite_code into code;
  if code is null then raise exception 'not_owner'; end if;
  return code;
end;
$$;

-- المغادرة: ضمانات المغادر المشتركة ترجع خاصة له. لو هو المالك تنتقل الملكية لأقدم عضو (أو تنحذف العائلة)
create or replace function public.leave_household()
returns void language plpgsql security definer set search_path = ''
as $$
declare hid uuid; next_owner uuid;
begin
  select household_id into hid from public.household_members where user_id = auth.uid();
  if hid is null then return; end if;
  update public.records set household_id = null where household_id = hid and user_id = auth.uid();
  delete from public.household_members where household_id = hid and user_id = auth.uid();
  if exists (select 1 from public.households where id = hid and owner_id = auth.uid()) then
    select user_id into next_owner from public.household_members where household_id = hid order by joined_at limit 1;
    if next_owner is null then
      delete from public.households where id = hid;
    else
      update public.households set owner_id = next_owner where id = hid;
      update public.household_members set role = 'owner' where household_id = hid and user_id = next_owner;
    end if;
  end if;
end;
$$;

-- المالك يشيل عضو: ضمانات العضو المشتركة ترجع خاصة له
create or replace function public.remove_household_member(p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare hid uuid;
begin
  select id into hid from public.households where owner_id = auth.uid();
  if hid is null or p_user = auth.uid() then raise exception 'not_allowed'; end if;
  update public.records set household_id = null where household_id = hid and user_id = p_user;
  delete from public.household_members where household_id = hid and user_id = p_user;
end;
$$;

revoke all on function public.create_household(text), public.join_household(text), public.regenerate_invite_code(),
  public.leave_household(), public.remove_household_member(uuid) from public, anon;
grant execute on function public.create_household(text), public.join_household(text), public.regenerate_invite_code(),
  public.leave_household(), public.remove_household_member(uuid) to authenticated;

-- 3) السجلات: عمود العائلة + المفتاح يصير sync_id (عشان العضو يعدّل سجل غيره بدون تكرار)
alter table public.records add column if not exists household_id uuid references public.households (id) on delete set null;
alter table public.records drop constraint if exists records_pkey;
alter table public.records add primary key (sync_id);
create unique index if not exists records_user_sync on public.records (user_id, sync_id);
create index if not exists records_household on public.records (household_id) where household_id is not null;

drop policy if exists "own records" on public.records;
drop policy if exists "read own or family" on public.records;
drop policy if exists "write own or family" on public.records;
drop policy if exists "update own or family" on public.records;
drop policy if exists "delete own" on public.records;
create policy "read own or family" on public.records for select
  using (user_id = auth.uid() or household_id in (select public.my_household_ids()));
create policy "write own or family" on public.records for insert
  with check (user_id = auth.uid() or household_id in (select public.my_household_ids()));
create policy "update own or family" on public.records for update
  using (user_id = auth.uid() or household_id in (select public.my_household_ids()))
  with check (user_id = auth.uid() or household_id in (select public.my_household_ids()));
create policy "delete own" on public.records for delete using (user_id = auth.uid());

-- 4) صور الضمانات المشتركة: في مجلد household/<id>/ يقرأه ويكتبه كل الأعضاء
drop policy if exists "household images" on storage.objects;
create policy "household images" on storage.objects for all
  using (bucket_id = 'images' and (storage.foldername(name))[1] = 'household'
         and (storage.foldername(name))[2] in (select id::text from public.my_household_ids() as id))
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = 'household'
         and (storage.foldername(name))[2] in (select id::text from public.my_household_ids() as id));

notify pgrst, 'reload schema';
