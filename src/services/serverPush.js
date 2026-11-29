// اشتراك الجهاز في التنبيهات من السيرفر (Web Push عبر دالة reminders في Supabase).
// لما يكون مفعّل، السيرفر هو اللي يرسل التنبيهات كل يوم حتى والتطبيق مسكّر.

import { loadSettings, updateSettings } from '../db/settingsRepo.js';
import { getCloud, getSession, SUPABASE_KEY, SUPABASE_URL } from './cloud.js';

const FN = `${SUPABASE_URL}/functions/v1/reminders`;

export const serverPushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const reminderPrefs = (s) => ({ warrantyReminderDays: s.warrantyReminderDays, returnReminderDays: s.returnReminderDays });

/** يشترك ويحفظ الاشتراك في السحابة. يرجع true لو نجح */
export async function enableServerPush() {
  if (!serverPushSupported() || Notification.permission !== 'granted') return false;
  const session = await getSession();
  if (!session) return false;
  const res = await fetch(`${FN}?action=vapid`, { headers: { apikey: SUPABASE_KEY } });
  if (!res.ok) throw new Error('function-unavailable');
  const { publicKey } = await res.json();
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // لو الاشتراك القديم بمفتاح ثاني نجدده
  if (sub && sub.options?.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    const neu = b64ToBytes(publicKey);
    if (old.length !== neu.length || old.some((b, i) => b !== neu[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  const j = sub.toJSON();
  const sb = await getCloud();
  const { error } = await sb.from('push_subscriptions').upsert(
    { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, settings: reminderPrefs(await loadSettings()), updated_at: new Date().toISOString() },
    { onConflict: 'user_id,endpoint' }
  );
  if (error) throw error;
  await updateSettings({ serverPush: { endpoint: j.endpoint, at: new Date().toISOString() } });
  return true;
}

/** تحديث أيام التنبيه في السيرفر لما تتغير في الإعدادات */
export async function syncServerPushPrefs() {
  const s = await loadSettings();
  if (!s.serverPush?.endpoint || !(await getSession())) return;
  const sb = await getCloud();
  await sb.from('push_subscriptions').update({ settings: reminderPrefs(s), updated_at: new Date().toISOString() }).eq('endpoint', s.serverPush.endpoint);
}

export async function disableServerPush() {
  const s = await loadSettings();
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub && (await getSession())) {
      const sb = await getCloud();
      await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    }
    await sub?.unsubscribe();
  } finally {
    if (s.serverPush) await updateSettings({ serverPush: null });
  }
}

/** إشعار تجربة من السيرفر. يرجع { devices, sent } */
export async function sendServerTest() {
  const session = await getSession();
  const res = await fetch(FN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ action: 'test' }),
  });
  if (!res.ok) throw new Error('function-unavailable');
  return res.json();
}
