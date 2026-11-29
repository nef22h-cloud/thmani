-- حذف الحساب + الملاحظات (الصقه كامل في SQL Editor واضغط Run)

-- 1) حذف الحساب: المستخدم يحذف نفسه وكل بياناته (الصور تنحذف من التطبيق قبلها)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from public.records where user_id = auth.uid();
  delete from public.push_subscriptions where user_id = auth.uid();
  delete from public.push_sent where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 2) الملاحظات والاقتراحات من داخل التطبيق (تقرأها من Table Editor ← feedback)
create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid default auth.uid(),
  message    text not null check (char_length(message) between 3 and 4000),
  contact    text check (char_length(contact) <= 200),
  meta       jsonb not null default '{}'::jsonb
);
alter table public.feedback enable row level security;
drop policy if exists "send feedback" on public.feedback;
-- أي أحد يقدر يرسل، وما أحد يقدر يقرأ (إلا أنت من لوحة التحكم)
create policy "send feedback" on public.feedback
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
grant insert on public.feedback to anon, authenticated;
