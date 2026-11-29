import { useEffect, useState } from 'react';
import { useSettings } from '../hooks/useSettings.jsx';
import { getSession, hasStoredSession } from '../services/cloud.js';
import { enableServerPush, sendServerTest, serverPushSupported } from '../services/serverPush.js';

/** حالة التنبيهات من السيرفر (تشتغل تلقائياً للمسجّلين) */
export default function ServerPushRow() {
  const { settings } = useSettings();
  const [state, setState] = useState('checking'); // checking | signedOut | unsupported | on | error
  const [msg, setMsg] = useState(null);
  const active = Boolean(settings.serverPush?.endpoint);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!serverPushSupported()) return setState('unsupported');
      if (!hasStoredSession() || !(await getSession())) return setState('signedOut');
      try {
        // نجدد الاشتراك كل مرة (يحدّث المفتاح والإعدادات لو تغيرت)
        const ok = await enableServerPush();
        if (!cancelled) setState(ok ? 'on' : 'error');
      } catch (e) {
        console.error(e);
        if (!cancelled) setState('error');
      }
    })();
    return () => (cancelled = true);
  }, []);

  async function test() {
    setMsg('نرسل…');
    try {
      const r = await sendServerTest();
      setMsg(r.sent ? 'أرسلنا إشعار تجربة من السيرفر. المفروض يوصلك خلال ثواني.' : 'ما قدرنا نوصل لجهازك. جرّب تطفي التنبيهات وتشغّلها مرة ثانية.');
    } catch {
      setMsg('خدمة التنبيهات في السيرفر ما تشتغل للحين.');
    }
  }

  const box = 'rounded-xl p-3 text-sm';
  if (state === 'checking') return null;
  if (state === 'unsupported')
    return <p className={`${box} bg-slate-50 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300`}>تنبيهات السيرفر تحتاج التطبيق مثبّت على الشاشة الرئيسية (iOS 16.4 أو أحدث).</p>;
  if (state === 'signedOut')
    return <p className={`${box} bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-100`}>سجّل دخول (فوق في «الحساب والمزامنة») عشان توصلك التنبيهات في وقتها حتى والتطبيق مسكّر.</p>;
  if (state === 'error' && !active)
    return <p className={`${box} bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100`}>تنبيهات السيرفر ما تشتغل للحين، فالتنبيهات توصلك لما تفتح التطبيق.</p>;
  return (
    <div className={`${box} space-y-2 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100`}>
      <p className="font-medium">✓ التنبيهات توصلك من السيرفر كل يوم الساعة 9 الصبح، حتى والتطبيق مسكّر</p>
      <button type="button" className="font-semibold text-emerald-800 underline underline-offset-4 dark:text-emerald-200" onClick={test}>
        جرّب إشعار من السيرفر
      </button>
      {msg && <p>{msg}</p>}
    </div>
  );
}
