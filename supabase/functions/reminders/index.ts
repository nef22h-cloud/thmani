// دالة Supabase: تنبيهات ضماني من السيرفر (توصل حتى والتطبيق مسكّر).
//
//   GET  ?action=vapid           → المفتاح العام للإشعارات (يتولّد أول مرة ويتحفظ)
//   POST {action:"test"}         → إشعار تجربة لأجهزة المستخدم (يحتاج تسجيل دخول)
//   POST {action:"run"}          → الفحص اليومي لكل المستخدمين (من الجدولة، يحتاج x-cron-secret)
//
// انشرها باسم "reminders" مع إيقاف "Verify JWT" (الدالة تتحقق بنفسها).

import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const SUBJECT = 'https://nef22h-cloud.github.io/thmani/';
const APP_URL = '/thmani/';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ===== حساب التنبيهات المستحقة (نفس منطق التطبيق) =====

export function todayIn(tz = 'Asia/Riyadh', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const daysBetween = (fromISO, toISO) => Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000);

export function daysLabel(n) {
  n = Math.abs(n);
  if (n === 0) return 'اليوم';
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

/**
 * warranties: بيانات الضمانات (data من جدول records)
 * settings: { warrantyReminderDays, returnReminderDays }
 * sent: Set لمفاتيح التنبيهات اللي انرسلت
 * يرجع [{ key, coveredKeys, title, body }]
 */
export function dueReminders(warranties, settings, sent, today) {
  const out = [];
  const wDays = settings?.warrantyReminderDays ?? [30, 7, 1];
  const rDays = settings?.returnReminderDays ?? [1];
  for (const w of warranties) {
    if (!w || w.claimed) continue;
    pick(w, 'warranty', w.expiryDate, wDays);
    if (w.returnDeadline) pick(w, 'return', w.returnDeadline, rDays);
    for (const e of w.extras ?? []) pick(w, `extra-${e.id}`, e.expiryDate, wDays, e);
  }
  return out;

  function pick(w, type, date, thresholds, extra) {
    if (!date) return;
    const left = daysBetween(today, date);
    if (left < 0) return;
    const hit = thresholds.map(Number).filter((t) => t >= 0 && left <= t).sort((a, b) => a - b);
    if (!hit.length) return;
    const key = (t) => `${w.syncId}:${type}:${date}:${t}`;
    if (sent.has(key(hit[0]))) return;
    out.push({ key: key(hit[0]), coveredKeys: hit.map(key), ...message(w, extra ? 'extra' : type, left, extra) });
  }
}

export function message(w, type, left, extra) {
  const name = w.productName || 'المنتج';
  const store = w.storeName || 'المتجر';
  const when = left === 0 ? 'ينتهي اليوم' : `ينتهي بعد ${daysLabel(left)}`;
  if (type === 'return') {
    const whenR = left === 0 ? 'آخر يوم اليوم' : `باقي ${daysLabel(left)}`;
    return { title: `مدة استرجاع ${name} قربت تخلص`, body: `${whenR} على مدة الاسترجاع/الاستبدال. لو المنتج ما عجبك أو فيه عيب، رجّعه لـ${store} الحين.` };
  }
  if (type === 'extra') {
    return { title: `ضمان ${extra.name} في ${name} ${when}`, body: `ضمان ${extra.name} في ${name} ${when}. لو فيه أي مشكلة فيه راجع ${store} أو الوكيل الحين.` };
  }
  return { title: `ضمان ${name} ${when}`, body: `ضمان ${name} ${when}، لو فيه أي مشكلة راجع ${store} الحين.` };
}

// ===== الخادم =====

async function handler(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const env = globalThis.Deno.env;
  const admin = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  // مفاتيح الإشعارات: نولّدها أول مرة ونحفظها (ما يشوفها أحد غير السيرفر)
  let { data: cfg, error } = await admin.from('push_config').select('*').eq('id', 1).single();
  if (error) return json({ error: 'setup: شغّل ملف push.sql أول' }, 500);
  if (!cfg.vapid_public) {
    const keys = webpush.generateVAPIDKeys();
    await admin.from('push_config').update({ vapid_public: keys.publicKey, vapid_private: keys.privateKey }).eq('id', 1);
    cfg = { ...cfg, vapid_public: keys.publicKey, vapid_private: keys.privateKey };
  }

  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  const action = new URL(req.url).searchParams.get('action') ?? body.action;
  if (action === 'vapid') return json({ publicKey: cfg.vapid_public });

  webpush.setVapidDetails(SUBJECT, cfg.vapid_public, cfg.vapid_private);
  const send = async (sub, payload) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 24 * 3600 });
      return true;
    } catch (e) {
      // الجهاز ألغى الاشتراك أو انحذف التطبيق: نشيله
      if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      return false;
    }
  };

  if (action === 'test') {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: 'unauthorized' }, 401);
    const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', u.user.id);
    let sent = 0;
    for (const s of subs ?? []) if (await send(s, { title: 'تنبيهات ضماني من السيرفر ✅', body: 'كذا بتوصلك التنبيهات حتى والتطبيق مسكّر.', data: { url: APP_URL } })) sent++;
    return json({ devices: subs?.length ?? 0, sent });
  }

  if (action === 'run') {
    if (req.headers.get('x-cron-secret') !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);
    const today = todayIn();
    const { data: subs } = await admin.from('push_subscriptions').select('*');
    const byUser = new Map();
    for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
    let notified = 0;
    for (const [userId, userSubs] of byUser) {
      // ضماناته + الضمانات المشتركة في عائلته (لو ميزة العائلة مفعّلة)
      const { data: fam } = await admin.from('household_members').select('household_id').eq('user_id', userId).maybeSingle();
      let recsQuery = admin.from('records').select('data').eq('kind', 'warranty').eq('deleted', false);
      recsQuery = fam?.household_id ? recsQuery.or(`user_id.eq.${userId},household_id.eq.${fam.household_id}`) : recsQuery.eq('user_id', userId);
      const [{ data: recs }, { data: sentRows }] = await Promise.all([recsQuery, admin.from('push_sent').select('key').eq('user_id', userId)]);
      const settings = userSubs.find((s) => s.settings && Object.keys(s.settings).length)?.settings ?? {};
      const due = dueReminders((recs ?? []).map((r) => r.data), settings, new Set((sentRows ?? []).map((r) => r.key)), today);
      for (const r of due) {
        let ok = false;
        for (const s of userSubs) ok = (await send(s, { title: r.title, body: r.body, tag: r.key, data: { url: APP_URL } })) || ok;
        if (ok) {
          await admin.from('push_sent').upsert(r.coveredKeys.map((key) => ({ user_id: userId, key })));
          notified++;
        }
      }
    }
    return json({ users: byUser.size, notified, today });
  }

  return json({ error: 'unknown action' }, 400);
}

if (globalThis.Deno?.serve) globalThis.Deno.serve(handler);
