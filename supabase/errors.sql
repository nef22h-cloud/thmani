-- سجل أخطاء التطبيق (الصقه في SQL Editor واضغط Run). تقرأه من Table Editor ← client_errors
create table if not exists public.client_errors (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  message    text not null check (char_length(message) <= 500),
  stack      text check (char_length(stack) <= 4000),
  path       text check (char_length(path) <= 200),
  version    text check (char_length(version) <= 20),
  ua         text check (char_length(ua) <= 300)
);
alter table public.client_errors enable row level security;
drop policy if exists "report errors" on public.client_errors;
-- التطبيق يقدر يرسل بس، وما أحد يقدر يقرأ (إلا أنت من لوحة التحكم)
create policy "report errors" on public.client_errors for insert to anon, authenticated with check (true);
grant insert on public.client_errors to anon, authenticated;
notify pgrst, 'reload schema';
