-- إعداد قاعدة بيانات ضماني على Supabase (الصقه كامل في SQL Editor واضغط Run)
-- كل مستخدم يشوف بياناته هو بس (Row Level Security).

-- السجلات: الضمانات والمطالبات وبيانات الصور (الصور نفسها في Storage)
create table if not exists public.records (
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  kind       text not null check (kind in ('warranty', 'claim', 'image', 'settings')),
  sync_id    text not null,
  data       jsonb not null default '{}'::jsonb,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, sync_id)
);
create index if not exists records_user_updated on public.records (user_id, updated_at);

alter table public.records enable row level security;
drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- اشتراكات الإشعارات (للتنبيهات والتطبيق مسكّر)
create table if not exists public.push_subscriptions (
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own subscriptions" on public.push_subscriptions;
create policy "own subscriptions" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- مخزن الصور (خاص): كل مستخدم في مجلد باسم معرّفه
insert into storage.buckets (id, name, public) values ('images', 'images', false)
  on conflict (id) do nothing;
drop policy if exists "own images" on storage.objects;
create policy "own images" on storage.objects
  for all using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

-- الصلاحيات: المشاريع الجديدة ما تعطي الجداول وصول تلقائي للـ API.
-- نعطي المستخدم المسجّل بس (authenticated)، والحماية الفعلية من سياسات RLS فوق.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.records to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
