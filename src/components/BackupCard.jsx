import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { BackupError } from '../lib/backup.js';
import { formatDate } from '../lib/dates.js';
import { createBackupFile, exportWarrantiesCsv, markBackupDone, PasswordNeeded, readBackupFile, restoreBackup, saveBackupFile } from '../services/backup.js';
import { WrongPasswordError } from '../lib/backupCrypto.js';
import { hasStoredSession } from '../services/cloud.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import Toast from './Toast.jsx';
import { DownloadIcon, FileIcon, LockIcon, UploadIcon } from './Icons.jsx';

export default function BackupCard() {
  const { settings } = useSettings();
  const counts = useLiveQuery(async () => ({ warranties: await db.warranties.count(), images: await db.images.count() }), []);
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(null); // 'export' | 'import'
  const [pending, setPending] = useState(null); // { data, summary } نسخة مختارة تنتظر التأكيد
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [toast, setToast] = useState(null);
  const [protect, setProtect] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pw, setPw] = useState({ a: '', b: '' });
  const [pwError, setPwError] = useState(null);
  const [askPw, setAskPw] = useState(null); // ملف مشفّر ينتظر كلمة السر

  const flash = (message, tone = 'info') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3500);
  };

  async function onExport() {
    if (protect) {
      if (pw.a.length < 6) return setPwError('كلمة السر لازم تكون 6 حروف أو أكثر');
      if (pw.a !== pw.b) return setPwError('كلمتين السر مو متطابقتين');
    }
    setPwError(null);
    setBusy('export');
    try {
      const { file, summary } = await createBackupFile({ password: protect ? pw.a : undefined });
      const how = await saveBackupFile(file);
      if (how === 'cancelled') return;
      await markBackupDone();
      flash(`تم حفظ نسخة${protect ? ' مشفّرة' : ''} فيها ${countLabel(summary.warranties, 'ضمان')} و${countLabel(summary.images, 'صورة')}`);
    } catch (err) {
      console.error(err);
      flash('ما قدرنا نجهّز النسخة. حاول مرة ثانية.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await openFile(file);
  }

  async function openFile(file, password) {
    try {
      setPending(await readBackupFile(file, password));
      setAskPw(null);
    } catch (err) {
      if (err instanceof PasswordNeeded) return setAskPw({ file, error: null });
      if (err instanceof WrongPasswordError) return setAskPw({ file, error: 'كلمة السر غلط' });
      flash(err instanceof BackupError ? err.message : 'ما قدرنا نقرأ الملف.', 'error');
    }
  }

  async function onCsv() {
    try {
      await exportWarrantiesCsv(settings);
    } catch (err) {
      console.error(err);
      flash('ما قدرنا نجهّز الجدول.', 'error');
    }
  }

  async function onRestore(mode) {
    const data = pending.data;
    setPending(null);
    setConfirmReplace(false);
    setBusy('import');
    try {
      const r = await restoreBackup(data, mode);
      const parts = [];
      if (r.added) parts.push(`أضفنا ${countLabel(r.added, 'ضمان')}`);
      if (r.updated) parts.push(`حدّثنا ${countLabel(r.updated, 'ضمان')}`);
      if (!parts.length) parts.push('كل الضمانات اللي في النسخة موجودة عندك أصلاً');
      flash(`تم الاسترجاع: ${parts.join('، ')}`);
    } catch (err) {
      console.error(err);
      flash('صار خطأ أثناء الاسترجاع وما تغيّر شي. حاول مرة ثانية.', 'error');
    } finally {
      setBusy(null);
    }
  }

  const hasData = (counts?.warranties ?? 0) > 0;
  // مسجّل ومتزامن: السحابة هي النسخة الأساسية، والنسخة اليدوية خيار إضافي
  const inCloud = hasStoredSession() && Boolean(settings.sync?.lastSyncAt);

  if (inCloud && !expanded) {
    return (
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">النسخة الاحتياطية</h2>
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">✓ بياناتك محفوظة في السحابة تلقائياً مع كل تعديل.</p>
        <button type="button" className="flex w-full items-center justify-between text-sm font-medium text-brand-700 dark:text-brand-400" onClick={() => setExpanded(true)}>
          نسخة يدوية، استرجاع، وتصدير Excel <span aria-hidden>⌄</span>
        </button>
      </section>
    );
  }

  return (
    <section className="card space-y-4 p-4">
      <div>
        <h2 className="font-bold">{inCloud ? 'نسخة يدوية (اختياري)' : 'النسخة الاحتياطية'}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {inCloud
            ? 'السحابة تحفظ بياناتك تلقائياً. النسخة اليدوية ملف تحتفظ فيه بنفسك، ويفيدك لو حذفت شي بالغلط (لأن الحذف يتزامن لكل أجهزتك).'
            : 'بياناتك محفوظة في هذا الجهاز بس. خذ نسخة واحفظها في الملفات أو Google Drive أو iCloud، عشان لو غيّرت جوالك أو انمسحت بيانات المتصفح ترجّعها. أو سجّل دخول عشان تنحفظ في السحابة تلقائياً.'}
        </p>
      </div>

      <div className={`rounded-xl p-3 text-sm ${settings.lastBackupAt ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'}`}>
        {settings.lastBackupAt
          ? `آخر نسخة: ${formatDate(settings.lastBackupAt.slice(0, 10), { hijri: settings.showHijri })}`
          : hasData
            ? 'ما أخذت نسخة احتياطية للحين'
            : 'لا توجد بيانات للنسخ للحين'}
      </div>

      {hasData && (
        <div className="space-y-2">
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-brand-700" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
            <span className="flex items-center gap-1.5">
              <LockIcon className="size-4" /> احمِ النسخة بكلمة سر (تشفير)
            </span>
          </label>
          {protect && (
            <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <input type="password" className="input" placeholder="كلمة السر (6 حروف أو أكثر)" value={pw.a} onChange={(e) => setPw((p) => ({ ...p, a: e.target.value }))} autoComplete="new-password" />
              <input type="password" className="input" placeholder="أعد كتابة كلمة السر" value={pw.b} onChange={(e) => setPw((p) => ({ ...p, b: e.target.value }))} autoComplete="new-password" />
              <p className="text-xs text-amber-700 dark:text-amber-300">لو نسيت كلمة السر ما فيه أي طريقة تفتح النسخة. احفظها في مكان آمن.</p>
              {pwError && <p className="text-sm text-red-600 dark:text-red-400">{pwError}</p>}
            </div>
          )}
        </div>
      )}

      <button className="btn-primary w-full" onClick={onExport} disabled={!hasData || busy}>
        <DownloadIcon className="size-5" />
        {busy === 'export' ? 'نجهّز النسخة…' : 'خذ نسخة احتياطية'}
      </button>
      {hasData && (
        <p className="-mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
          {countLabel(counts.warranties, 'ضمان')} و{countLabel(counts.images, 'صورة')}
        </p>
      )}

      <button className="btn-secondary w-full" onClick={() => fileRef.current.click()} disabled={!!busy}>
        <UploadIcon className="size-5" />
        {busy === 'import' ? 'نسترجع…' : 'استرجع من نسخة'}
      </button>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />

      <button className="btn-secondary w-full" onClick={onCsv} disabled={!hasData || !!busy}>
        <FileIcon className="size-5" />
        صدّر جدول Excel
      </button>

      {askPw && <PasswordDialog error={askPw.error} onSubmit={(p) => openFile(askPw.file, p)} onCancel={() => setAskPw(null)} />}

      {pending && !confirmReplace && (
        <RestoreDialog
          summary={pending.summary}
          hasData={hasData}
          showHijri={settings.showHijri}
          onMerge={() => onRestore('merge')}
          onReplace={() => (hasData ? setConfirmReplace(true) : onRestore('replace'))}
          onCancel={() => setPending(null)}
        />
      )}
      <ConfirmDialog
        open={confirmReplace}
        title="متأكد تبي تستبدل كل شي؟"
        message={`بنمسح ${countLabel(counts?.warranties ?? 0, 'ضمان')} الموجودة في الجهاز ونحط بدالها محتوى النسخة. ما تقدر تتراجع.`}
        confirmLabel="امسح واسترجع"
        danger
        onConfirm={() => onRestore('replace')}
        onCancel={() => {
          setConfirmReplace(false);
          setPending(null);
        }}
      />
      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </section>
  );
}

function RestoreDialog({ summary, hasData, showHijri, onMerge, onReplace, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onCancel} role="dialog" aria-modal="true">
      <div className="card w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()} style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        <h2 className="text-lg font-bold">استرجاع النسخة</h2>
        <ul className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
          <li>• {countLabel(summary.warranties, 'ضمان')}</li>
          <li>• {countLabel(summary.images, 'صورة')}</li>
          {summary.claims > 0 && <li>• {countLabel(summary.claims, 'مطالبة')}</li>}
          {summary.exportedAt && <li>• تاريخ النسخة: {formatDate(summary.exportedAt.slice(0, 10), { hijri: showHijri })}</li>}
        </ul>
        {hasData ? (
          <>
            <button className="btn-primary w-full" onClick={onMerge}>
              ادمجها مع بياناتي
            </button>
            <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">نضيف الضمانات اللي مو عندك، ونحدّث اللي تعديلها في النسخة أحدث. ما نمسح شي.</p>
            <button className="btn w-full text-red-600 ring-1 ring-red-200 dark:text-red-400 dark:ring-red-900" onClick={onReplace}>
              استبدل كل البيانات
            </button>
          </>
        ) : (
          <button className="btn-primary w-full" onClick={onReplace}>
            استرجع
          </button>
        )}
        <button className="btn-secondary w-full" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </div>
  );
}

/** "ضمان واحد" / "ضمانين" / "3 ضمانات" / "11 ضمان" */
export function countLabel(n, word) {
  const forms = {
    'ضمان': ['ضمان واحد', 'ضمانين', 'ضمانات'],
    'صورة': ['صورة وحدة', 'صورتين', 'صور'],
    'مطالبة': ['مطالبة وحدة', 'مطالبتين', 'مطالبات'],
  }[word];
  if (n === 0) return `0 ${word}`;
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  if (n <= 10) return `${n} ${forms[2]}`;
  return `${n} ${word}`;
}

function PasswordDialog({ error, onSubmit, onCancel }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onCancel} role="dialog" aria-modal="true">
      <form
        className="card w-full max-w-sm space-y-4 p-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onSubmit(value);
          setBusy(false);
        }}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <h2 className="text-lg font-bold">النسخة محمية بكلمة سر</h2>
        <input type="password" className="input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="كلمة السر" autoFocus autoComplete="current-password" />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            إلغاء
          </button>
          <button type="submit" className="btn-primary" disabled={!value || busy}>
            {busy ? 'نفتح…' : 'افتح'}
          </button>
        </div>
      </form>
    </div>
  );
}
