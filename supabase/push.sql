-- التنبيهات من السيرفر (الصقه كامل في SQL Editor واضغط Run بعد ما تنشر دالة reminders)

-- إضافات Supabase المطلوبة: جدولة يومية + طلبات HTTP من قاعدة البيانات
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- إعدادات التنبيه لكل جهاز (أيام التنبيه قبل الانتهاء)
alter table public.push_subscriptions add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.push_subscriptions add column if not exists updated_at timestamptz not null default now();

-- مفاتيح الإشعارات ورمز الجدولة: يقرأها السيرفر بس (بدون أي صلاحية للمستخدمين)
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text,
  vapid_private text,
  cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.push_config enable row level security;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- التنبيهات اللي انرسلت (عشان ما تتكرر)
create table if not exists public.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_sent enable row level security;

-- كل يوم الساعة 6 الصبح UTC = 9 الصبح بتوقيت السعودية
select cron.unschedule(jobid) from cron.job where jobname = 'damani-reminders';
select cron.schedule(
  'damani-reminders',
  '0 6 * * *',
  $$
  select net.http_post(
    url := 'https://dxadqbjafugjiwmmamoa.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{"action":"run"}'::jsonb
  );
  $$
);

-- صلاحيات حساب السيرفر (service_role) على الجداول اللي تستخدمها الدالة
grant usage on schema public to service_role;
grant select, insert, update, delete on public.push_config, public.push_sent, public.push_subscriptions, public.records to service_role;
