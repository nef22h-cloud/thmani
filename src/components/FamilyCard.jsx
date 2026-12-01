import { FamilyIcon } from './Icons.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createFamily, getFamily, joinFamily, leaveFamily, regenerateInviteCode, removeMember } from '../services/family.js';
import { getSession, hasStoredSession } from '../services/cloud.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useSettings } from '../hooks/useSettings.jsx';

const APP_LINK = 'https://nef22h-cloud.github.io/thmani/';

/** العائلة: مشاركة ضمانات البيت مع أهلك */
export default function FamilyCard() {
  const [state, setState] = useState('loading'); // loading | signedOut | unavailable | ready
  const [family, setFamily] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [confirm, setConfirm] = useState(null); // { type: 'leave' } | { type: 'remove', member }

  async function load() {
    try {
      if (!hasStoredSession() || !(await getSession())) return setState('signedOut');
      setFamily(await getFamily());
      setState('ready');
    } catch (e) {
      // الجداول مو موجودة للحين (ما انشغل family.sql)
      setState(/PGRST205|household/.test(`${e?.code} ${e?.message}`) ? 'unavailable' : 'ready');
    }
  }
  // نعيد التحميل مع أي تغيّر في الحساب: تسجيل خروج (sync يصير فاضي)، دخول، أو حساب ثاني
  const { settings, ready } = useSettings();
  const accountKey = settings.sync?.uid ?? (settings.sync ? 'pending' : 'none');
  useEffect(() => {
    if (!ready) return;
    setFamily(null);
    setState('loading');
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, accountKey]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const f = await fn();
      if (f !== undefined) setFamily(f);
      if (okMsg) setMsg(okMsg);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  async function share() {
    const text = `انضم لعائلتنا في تطبيق ضماني عشان نشوف ضمانات البيت مع بعض 🏠\n1) افتح التطبيق: ${APP_LINK}\n2) سجّل حساب\n3) تبويب «العائلة» تحت ← انضم بكود: ${family.inviteCode}`;
    try {
      if (navigator.share) await navigator.share({ title: 'دعوة لعائلة ضماني', text });
      else {
        await navigator.clipboard.writeText(text);
        setMsg('نسخنا الدعوة، الصقها لأهلك في واتساب');
      }
    } catch {
      /* ألغى المشاركة */
    }
  }

  if (state === 'loading') return null;

  return (
    <section className="card space-y-4 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lilac text-[#5b3fb0] dark:bg-violet-950/60 dark:text-violet-300" aria-hidden>
          <FamilyIcon className="size-6" />
        </span>
        <div>
          <h2 className="font-bold">العائلة</h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">شارك ضمانات البيت (الثلاجة، المكيف، الغسالة…) مع أهلك. كل واحد بحسابه، والضمانات المشتركة يشوفها ويعدّلها الكل وتوصلهم تنبيهاتها.</p>
        </div>
      </div>

      {state === 'signedOut' && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
          سجّل دخول من <Link to="/settings" className="font-medium text-brand-700 underline dark:text-brand-400">الإعدادات ← الحساب والمزامنة</Link> عشان تسوي عائلة أو تنضم لها.
        </p>
      )}
      {state === 'unavailable' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">ميزة العائلة تحتاج تفعيل في السيرفر (ملف family.sql).</p>}

      {state === 'ready' && !family && (
        <div className="space-y-4">
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => createFamily(name.trim()), 'سوّينا العائلة. أرسل الكود لأهلك.');
            }}
          >
            <p className="label">سوّ عائلة جديدة</p>
            <div className="flex gap-2">
              <input className="input flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: بيت نايف" maxLength={60} />
              <button type="submit" className="btn-primary shrink-0 px-5" disabled={busy || !name.trim()}>
                إنشاء
              </button>
            </div>
          </form>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => joinFamily(code), 'انضميت للعائلة ✓ ونزّلنا ضماناتها المشتركة.');
            }}
          >
            <p className="label">أو انضم لعائلة بكود</p>
            <div className="flex gap-2">
              <input
                className="input flex-1 text-center tracking-[0.3em] uppercase"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8))}
                placeholder="AB12CD34"
                autoCapitalize="characters"
              />
              <button type="submit" className="btn-secondary shrink-0 px-5" disabled={busy || code.length < 8}>
                انضمام
              </button>
            </div>
          </form>
        </div>
      )}

      {state === 'ready' && family && (
        <div className="space-y-3">
          <div className="rounded-xl bg-violet-50 p-3 dark:bg-violet-950/40">
            <p className="font-semibold">{family.name}</p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{family.members.length === 1 ? 'أنت بس للحين. أرسل الكود لأهلك.' : `${family.members.length} أعضاء`}</p>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {family.members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate">
                  <span dir="ltr">{m.name}</span>
                  {m.isMe && <span className="ms-1 text-sm text-slate-500"> (أنت)</span>}
                  {m.role === 'owner' && <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">صاحب العائلة</span>}
                </span>
                {family.isOwner && !m.isMe && (
                  <button type="button" className="shrink-0 text-sm text-red-600 dark:text-red-400" onClick={() => setConfirm({ type: 'remove', member: m })}>
                    إزالة
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-dashed border-slate-300 p-3 text-center dark:border-slate-700">
            <p className="text-sm text-slate-500 dark:text-slate-400">كود الدعوة</p>
            <p className="my-1 text-2xl font-bold tracking-[0.3em]" dir="ltr">
              {family.inviteCode}
            </p>
            <div className="mt-2 flex justify-center gap-4 text-sm font-medium text-brand-700 dark:text-brand-400">
              <button type="button" onClick={share}>
                أرسل الدعوة
              </button>
              {family.isOwner && (
                <button type="button" onClick={() => run(regenerateInviteCode, 'غيّرنا الكود. الكود القديم ما عاد يشتغل.')} disabled={busy}>
                  كود جديد
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">عشان تشارك ضمان: افتحه ← تعديل ← فعّل «شارك مع العائلة».</p>

          <button type="button" className="w-full text-sm text-red-600 dark:text-red-400" onClick={() => setConfirm({ type: 'leave' })}>
            اطلع من العائلة
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {msg && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{msg}</p>}

      <ConfirmDialog
        open={confirm?.type === 'leave'}
        title="تطلع من العائلة؟"
        message="ضماناتك اللي شاركتها ترجع خاصة لك، وضمانات أهلك المشتركة تنشال من جهازك. تقدر ترجع بالكود."
        confirmLabel="اطلع"
        danger
        onConfirm={() => {
          setConfirm(null);
          run(async () => {
            await leaveFamily();
            return null;
          }, 'طلعت من العائلة.');
        }}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.type === 'remove'}
        title={`تشيل ${confirm?.member?.name ?? ''} من العائلة؟`}
        message="ضماناته اللي شاركها ترجع خاصة له، وما عاد يشوف ضمانات العائلة."
        confirmLabel="إزالة"
        danger
        onConfirm={() => {
          const m = confirm.member;
          setConfirm(null);
          run(() => removeMember(m.userId));
        }}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
