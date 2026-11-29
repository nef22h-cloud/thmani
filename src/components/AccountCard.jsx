import { useEffect, useState } from 'react';
import { useSettings } from '../hooks/useSettings.jsx';
import { getSession, hasStoredSession, onAuthChange, sendLoginCode, signOutCloud, verifyLoginCode } from '../services/cloud.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { CloudIcon } from './Icons.jsx';

/** الحساب والمزامنة السحابية: تسجيل دخول برمز يوصل للإيميل */
export default function AccountCard() {
  const { settings } = useSettings();
  const [session, setSession] = useState(undefined); // undefined = نحمّل
  const [step, setStep] = useState('email'); // email | code
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState(null);
  const [confirmOut, setConfirmOut] = useState(false);

  useEffect(() => {
    let off;
    getSession().then(setSession).catch(() => setSession(null));
    if (hasStoredSession()) onAuthChange(setSession).then((u) => (off = u));
    return () => off?.();
  }, []);

  async function onSend(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await sendLoginCode(email.trim().toLowerCase());
      setStep('code');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onVerify(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const s = await verifyLoginCode(email.trim().toLowerCase(), code.trim());
      setSession(s);
      setCode('');
      const { startAutoSync } = await import('../services/sync.js');
      startAutoSync();
      await runSync();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function runSync() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const { syncNow } = await import('../services/sync.js');
      const r = await syncNow();
      if (r.skipped) return;
      const parts = [r.pushed && `رفعنا ${r.pushed}`, r.pulled && `نزّلنا ${r.pulled}`, r.deleted && `حذفنا ${r.deleted}`].filter(Boolean);
      setSyncMsg(parts.length ? `تمت المزامنة: ${parts.join('، ')}` : 'كل شي متزامن ✓');
    } catch (err) {
      console.error(err);
      setSyncMsg(err?.message === 'offline' ? 'ما فيه إنترنت. بنزامن لما يرجع الاتصال.' : 'تعذّرت المزامنة. بنحاول مرة ثانية تلقائياً.');
    } finally {
      setSyncing(false);
    }
  }

  async function onSignOut() {
    setConfirmOut(false);
    await signOutCloud();
    setSession(null);
    setStep('email');
  }

  const last = settings.sync?.lastSyncAt;

  return (
    <section className="card space-y-4 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
          <CloudIcon className="size-6" />
        </span>
        <div>
          <h2 className="font-bold">الحساب والمزامنة</h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {session ? 'ضماناتك تتزامن تلقائياً بين أجهزتك، ومحفوظة لو ضاع جوالك.' : 'سجّل دخول بإيميلك عشان تنحفظ ضماناتك في السحابة وتلقاها في أي جهاز.'}
          </p>
        </div>
      </div>

      {session === undefined ? null : session ? (
        <>
          <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
            <p>
              مسجّل باسم: <strong dir="ltr">{session.user.email}</strong>
            </p>
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              {syncing ? 'نزامن…' : last ? `آخر مزامنة: ${new Date(last).toLocaleString('ar-SA-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}` : settings.sync?.lastError ? 'آخر محاولة مزامنة فشلت' : 'ما تمت مزامنة للحين'}
            </p>
          </div>
          {syncMsg && <p className="text-center text-sm text-slate-600 dark:text-slate-300">{syncMsg}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-primary" onClick={runSync} disabled={syncing}>
              {syncing ? 'نزامن…' : 'زامن الحين'}
            </button>
            <button className="btn-secondary" onClick={() => setConfirmOut(true)}>
              تسجيل خروج
            </button>
          </div>
        </>
      ) : step === 'email' ? (
        <form onSubmit={onSend} className="space-y-3">
          <input type="email" inputMode="email" autoComplete="email" dir="ltr" className="input text-left" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy || !email.includes('@')}>
            {busy ? 'نرسل…' : 'أرسل رمز الدخول'}
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">بيوصلك إيميل فيه رمز من أرقام. ما يحتاج كلمة سر.</p>
        </form>
      ) : (
        <form onSubmit={onVerify} className="space-y-3">
          <p className="text-sm">
            أرسلنا رمز إلى <strong dir="ltr">{email}</strong>. اكتبه هنا (شيّك على مجلد الرسائل غير المرغوب فيها لو ما لقيته).
          </p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            className="input text-center text-2xl tracking-[0.4em]"
            placeholder="••••••"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
            autoFocus
          />
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy || code.length < 6}>
            {busy ? 'نتحقق…' : 'دخول'}
          </button>
          <button type="button" className="w-full text-sm font-medium text-brand-700 dark:text-brand-400" onClick={() => (setStep('email'), setError(null))}>
            غيّر الإيميل أو أرسل رمز جديد
          </button>
        </form>
      )}

      <ConfirmDialog
        open={confirmOut}
        title="تسجيل خروج؟"
        message="ضماناتك تبقى في هذا الجهاز ومحفوظة في السحابة، بس توقف المزامنة لين تسجّل دخول مرة ثانية."
        confirmLabel="تسجيل خروج"
        onConfirm={onSignOut}
        onCancel={() => setConfirmOut(false)}
      />
    </section>
  );
}
