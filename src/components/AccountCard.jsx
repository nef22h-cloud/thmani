import { useEffect, useState } from 'react';
import { useSettings } from '../hooks/useSettings.jsx';
import { consumeAuthRedirect, deleteAccount, getSession, hasStoredSession, onAuthChange, sendPasswordReset, signIn, signOutCloud, signUp, updatePassword } from '../services/cloud.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { disableServerPush } from '../services/serverPush.js';
import { CloudIcon } from './Icons.jsx';
import Captcha, { captchaEnabled } from './Captcha.jsx';
import { Link } from 'react-router-dom';
import { resetAllData } from '../services/lock.js';
import { localCount, localOwner, wipeLocalData } from '../services/localData.js';
import { loadSettings, updateSettings } from '../db/settingsRepo.js';

/** الحساب والمزامنة السحابية: تسجيل دخول برمز يوصل للإيميل */
export default function AccountCard() {
  const { settings } = useSettings();
  const [session, setSession] = useState(undefined); // undefined = نحمّل
  const [mode, setMode] = useState('signin'); // signin | signup | forgot | newPassword
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [info, setInfo] = useState(null);
  const [captcha, setCaptcha] = useState(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaDown, setCaptchaDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [guestCount, setGuestCount] = useState(null);
  const [outWarn, setOutWarn] = useState(false);

  useEffect(() => {
    let off;
    // انفتح التطبيق من رابط إيميل (تأكيد الحساب أو استرجاع كلمة السر)
    consumeAuthRedirect()
      .then((type) => {
        if (type === 'recovery') setMode('newPassword');
        else if (type) setInfo('تم تأكيد إيميلك ✓');
      })
      .catch((e) => setError(e.message))
      .finally(() =>
        getSession()
          .then(async (sess) => {
            setSession(sess);
            // قرار معلّق (انقفل التطبيق قبل ما يختار وش يسوي بضمانات الضيف)
            if (sess && (await loadSettings()).sync?.guestPending) setGuestCount(await localCount());
          })
          .catch(() => setSession(null))
      );
    if (hasStoredSession()) onAuthChange(setSession).then((u) => (off = u));
    return () => off?.();
  }, []);

  const startSync = async () => {
    const { startAutoSync } = await import('../services/sync.js');
    startAutoSync();
    await runSync();
  };

  const afterLogin = async (s) => {
    setSession(s);
    setPassword('');
    const [owner, count] = await Promise.all([localOwner(), localCount()]);
    if (count > 0 && owner && owner !== s.user.id) {
      // بيانات حساب ثاني في الجهاز: نمسحها (محفوظة في حساب صاحبها) ونبدأ نظيف
      await wipeLocalData();
    } else if (count > 0 && !owner) {
      // ضمانات أضافها قبل تسجيل الدخول: نسأله بدل ما ندمجها
      await updateSettings({ sync: { guestPending: true } });
      setGuestCount(count);
      return;
    }
    await startSync();
  };

  async function decideGuest(keep) {
    setGuestCount(null);
    if (keep) await updateSettings({ sync: null });
    else await wipeLocalData();
    await startSync();
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const mail = email.trim().toLowerCase();
    setBusy(true);
    try {
      if (mode === 'signin') await afterLogin(await signIn(mail, password, captcha));
      else if (mode === 'signup') {
        if (password.length < 8) throw new Error('كلمة السر لازم تكون 8 حروف أو أكثر.');
        const r = await signUp(mail, password, captcha);
        if (r.session) await afterLogin(r.session);
        else {
          setInfo('أرسلنا لك إيميل تأكيد. اضغط الرابط اللي فيه، وبعدها ارجع هنا وسجّل دخول.');
          setMode('signin');
        }
      } else if (mode === 'forgot') {
        await sendPasswordReset(mail, captcha);
        setInfo('أرسلنا لك رابط. افتحه واختر كلمة سر جديدة، وبعدها سجّل دخول بها هنا.');
        setMode('signin');
      } else if (mode === 'newPassword') {
        if (password.length < 8) throw new Error('كلمة السر لازم تكون 8 حروف أو أكثر.');
        await updatePassword(password);
        setInfo('تم تغيير كلمة السر ✓');
        setMode('signin');
        await afterLogin(await getSession());
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      // رمز التحقق يُستخدم مرة وحدة
      if (captchaEnabled) {
        setCaptcha(null);
        setCaptchaKey((k) => k + 1);
      }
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

  async function onSignOut(force = false) {
    setConfirmOut(false);
    setOutWarn(false);
    // نرفع آخر التعديلات قبل ما نمسح الجهاز
    if (!force && !settings.sync?.guestPending) {
      try {
        const { syncNow } = await import('../services/sync.js');
        await syncNow();
      } catch {
        setOutWarn(true);
        return;
      }
    }
    await disableServerPush().catch(() => {});
    await signOutCloud();
    // ضمانات الحساب تنشال من الجهاز (محفوظة في السحابة، وترجع لما يدخل صاحبها)
    await wipeLocalData();
    setSession(null);
    setMode('signin');
  }

  const last = settings.sync?.lastSyncAt;

  return (
    <section className="card space-y-4 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mint text-brand-700 dark:bg-emerald-950/50 dark:text-emerald-300">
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
          {guestCount != null && (
            <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-semibold">عندك {guestCount === 1 ? 'ضمان واحد' : guestCount === 2 ? 'ضمانين' : `${guestCount} ضمانات`} في هذا الجهاز من قبل تسجيل الدخول</p>
              <p>تبي تضيفها لحسابك (<span dir="ltr">{session.user.email}</span>)؟</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn-primary" onClick={() => decideGuest(true)}>
                  أضفها لحسابي
                </button>
                <button type="button" className="btn-secondary" onClick={() => decideGuest(false)}>
                  امسحها من الجهاز
                </button>
              </div>
            </div>
          )}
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
          <button type="button" className="w-full pt-1 text-sm text-red-600 dark:text-red-400" onClick={() => setDeleting(true)}>
            حذف حسابي
          </button>
          {deleting && (
            <DeleteAccountDialog
              email={session.user.email}
              onCancel={() => setDeleting(false)}
              onDeleted={async (wipe) => {
                if (wipe) return resetAllData();
                await updateSettings({ sync: null, family: null, serverPush: null });
                setDeleting(false);
                setSession(null);
                setMode('signin');
                setInfo('انحذف حسابك وكل بياناتك من السحابة. نسختك في هذا الجهاز باقية.');
              }}
            />
          )}
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3">
          {mode !== 'newPassword' && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {[
                ['signin', 'عندي حساب'],
                ['signup', 'حساب جديد'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => (setMode(id), setError(null))}
                  aria-pressed={mode === id}
                  className={`min-h-10 rounded-lg text-sm font-medium ${mode === id ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {mode === 'newPassword' && <p className="font-medium">اختر كلمة سر جديدة</p>}
          {mode !== 'newPassword' && (
            <input type="email" inputMode="email" autoComplete="email" dir="ltr" className="input text-left" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required aria-label="الإيميل" />
          )}
          {mode !== 'forgot' && (
            <input
              type="password"
              dir="ltr"
              className="input text-left"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder={mode === 'signin' ? 'كلمة السر' : 'كلمة سر (8 حروف أو أكثر)'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              aria-label="كلمة السر"
            />
          )}
          {mode !== 'newPassword' && <Captcha key={captchaKey} onToken={setCaptcha} onUnavailable={() => setCaptchaDown(true)} />}
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {info && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{info}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy || (mode !== 'newPassword' && !email.includes('@')) || (mode !== 'forgot' && !password) || (captchaEnabled && !captchaDown && mode !== 'newPassword' && !captcha)}>
            {busy ? 'لحظة…' : { signin: 'دخول', signup: 'سجّل حساب', forgot: 'أرسل رابط استرجاع', newPassword: 'حفظ كلمة السر' }[mode]}
          </button>
          {mode === 'signup' && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              بالتسجيل توافق على{' '}
              <Link to="/terms" className="font-medium text-brand-700 underline dark:text-brand-400">
                شروط الاستخدام
              </Link>{' '}
              و
              <Link to="/privacy" className="font-medium text-brand-700 underline dark:text-brand-400">
                سياسة الخصوصية
              </Link>
            </p>
          )}
          {mode === 'signin' && (
            <button type="button" className="w-full text-sm font-medium text-brand-700 dark:text-brand-400" onClick={() => (setMode('forgot'), setError(null))}>
              نسيت كلمة السر؟
            </button>
          )}
          {mode === 'forgot' && (
            <button type="button" className="w-full text-sm font-medium text-brand-700 dark:text-brand-400" onClick={() => setMode('signin')}>
              رجوع لتسجيل الدخول
            </button>
          )}
        </form>
      )}

      <ConfirmDialog
        open={outWarn}
        title="ما قدرنا نرفع آخر تعديلاتك"
        message="يمكن ما فيه إنترنت. لو طلعت الحين، التعديلات اللي ما ارتفعت للسحابة بتضيع من هذا الجهاز."
        confirmLabel="اطلع على أي حال"
        danger
        onConfirm={() => onSignOut(true)}
        onCancel={() => setOutWarn(false)}
      />
      <ConfirmDialog
        open={confirmOut}
        title="تسجيل خروج؟"
        message="ضماناتك محفوظة في السحابة، وبتنشال من هذا الجهاز لين تسجّل دخول مرة ثانية."
        confirmLabel="تسجيل خروج"
        onConfirm={() => onSignOut()}
        onCancel={() => setConfirmOut(false)}
      />
    </section>
  );
}

function DeleteAccountDialog({ email, onCancel, onDeleted }) {
  const [password, setPassword] = useState('');
  const [wipe, setWipe] = useState(false);
  const [captcha, setCaptcha] = useState(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaDown, setCaptchaDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await disableServerPush().catch(() => {});
      await deleteAccount(password, captcha);
      await onDeleted(wipe);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onCancel} role="dialog" aria-modal="true">
      <form className="card w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()} onSubmit={onSubmit} style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        <h2 className="text-lg font-bold text-red-600 dark:text-red-400">حذف الحساب نهائياً</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          بينحذف حساب <strong dir="ltr">{email}</strong> وكل ضماناتك ومطالباتك وصورك من السحابة، وتتوقف التنبيهات من السيرفر. ما تقدر تتراجع.
        </p>
        <input type="password" className="input" dir="ltr" placeholder="كلمة السر للتأكيد" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required aria-label="كلمة السر" />
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 accent-red-600" checked={wipe} onChange={(e) => setWipe(e.target.checked)} />
          <span>امسح بياناتي من هذا الجهاز بعد (لو ما اخترته، تبقى ضماناتك في الجوال بدون مزامنة)</span>
        </label>
        <Captcha key={captchaKey} onToken={setCaptcha} onUnavailable={() => setCaptchaDown(true)} />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            إلغاء
          </button>
          <button type="submit" className="btn bg-red-600 text-white" disabled={busy || !password || (captchaEnabled && !captchaDown && !captcha)}>
            {busy ? 'نحذف…' : 'احذف حسابي'}
          </button>
        </div>
      </form>
    </div>
  );
}
