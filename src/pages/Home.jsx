import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { listWarranties } from '../db/warrantyRepo.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { needsBackupReminder } from '../lib/backup.js';
import { hasStoredSession } from '../services/cloud.js';
import { CATEGORIES, STATUS_LABELS } from '../lib/constants.js';
import { formatMoney } from '../lib/format.js';
import { daysUntil, getStatus, sortByExpiry, summarize } from '../lib/warranty.js';
import WarrantyCard from '../components/WarrantyCard.jsx';
import ProductThumb from '../components/ProductThumb.jsx';
import Onboarding, { needsOnboarding, markOnboarded } from '../components/Onboarding.jsx';
import { daysLabel } from '../lib/dates.js';
import { CloudIcon, SearchIcon, ShieldIcon, XIcon } from '../components/Icons.jsx';

export default function Home() {
  const { settings, update } = useSettings();
  const warranties = useLiveQuery(listWarranties, []);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [onboarding, setOnboarding] = useState(needsOnboarding);
  const signedIn = hasStoredSession();
  // المستخدمين الحاليين (عندهم ضمانات أو حساب) ما يشوفون الترحيب أبداً
  useEffect(() => {
    if (onboarding && (signedIn || warranties?.length)) {
      markOnboarded();
      setOnboarding(false);
    }
  }, [onboarding, signedIn, warranties]);

  const summary = useMemo(() => summarize(warranties ?? [], settings), [warranties, settings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (warranties ?? []).filter((w) => {
      if (status === 'family') {
        if (!w.householdId) return false;
      } else if (status !== 'all' && getStatus(w, settings) !== status) return false;
      if (category !== 'all' && w.category !== category) return false;
      if (!q) return true;
      return [w.productName, w.storeName, w.storeBranch, w.serialNumber, w.barcode].some((f) => f?.toLowerCase().includes(q));
    });
    return sortByExpiry(list, settings);
  }, [warranties, settings, query, status, category]);

  const showBackupReminder = useMemo(
    () =>
      // المسجّلين بياناتهم في السحابة، فما نذكّرهم بالنسخة اليدوية
      !(hasStoredSession() && settings.sync?.lastSyncAt) &&
      needsBackupReminder({
        count: warranties?.length ?? 0,
        lastBackupAt: settings.lastBackupAt,
        dismissedAt: settings.backupReminderDismissedAt,
        lastChangeAt: (warranties ?? []).reduce((m, w) => (w.updatedAt > m ? w.updatedAt : m), ''),
      }),
    [warranties, settings.lastBackupAt, settings.backupReminderDismissedAt, settings.sync?.lastSyncAt]
  );

  if (warranties === undefined) return null; // يحمّل
  if (onboarding && !signedIn && warranties.length === 0) return <Onboarding onDone={() => setOnboarding(false)} />;

  return (
    <div className="px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-butter text-[#6b4e00] dark:bg-[#6b4e00]/40 dark:text-[#ffe08a]">
            <ShieldIcon className="size-6" />
          </span>
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">{greeting()}</p>
            <h1 className="text-2xl font-extrabold">{warranties.length ? 'بيتك بأمان' : 'ضماني'}</h1>
          </div>
        </div>
      </header>

      {warranties.length > 0 && <Hero warranties={warranties} settings={settings} />}

      <section className="mt-4 flex gap-2.5" aria-label="ملخص">
        <Stat label="سارية" value={summary.active} className="flex-1 bg-mint text-brand-800 dark:bg-brand-800/40 dark:text-brand-100" />
        <Stat label="قرب يخلص" value={summary.expiring} className="flex-1 bg-butter text-[#5e4700] dark:bg-[#6b4e00]/40 dark:text-[#ffe08a]" />
        <Stat label="ر.س مضمونة" value={formatMoney(summary.totalValue).replace(' ر.س', '')} small className="flex-[1.35] bg-lilac text-[#45397a] dark:bg-[#4a3a8c]/40 dark:text-[#d9cfff]" />
      </section>

      {showBackupReminder && (
        <BackupReminder neverBackedUp={!settings.lastBackupAt} onDismiss={() => update({ backupReminderDismissedAt: new Date().toISOString() })} />
      )}

      {warranties.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="relative mt-6">
            <SearchIcon className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم المنتج أو المتجر أو الرقم التسلسلي"
              className="input pr-11"
            />
          </div>

          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            <Chip active={status === 'all'} onClick={() => setStatus('all')}>الكل</Chip>
            {(warranties ?? []).some((w) => w.householdId) && (
              <Chip active={status === 'family'} onClick={() => setStatus('family')}>
                العائلة
              </Chip>
            )}
            {Object.entries(STATUS_LABELS).map(([id, label]) => (
              <Chip key={id} active={status === id} onClick={() => setStatus(id)}>
                {id === 'claimed' ? 'مطالبة' : label}
              </Chip>
            ))}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="shrink-0 rounded-full bg-white px-3 py-2 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
              aria-label="التصنيف"
            >
              <option value="all">كل التصنيفات</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>

          <section className="mt-4 space-y-3">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-slate-500">ما فيه نتائج مطابقة</p>
            ) : (
              filtered.map((w) => <WarrantyCard key={w.id} warranty={w} settings={settings} />)
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, small, className = '' }) {
  return (
    <div className={`rounded-3xl px-3.5 py-3 ${className}`}>
      <p className={`num font-extrabold leading-tight ${small ? 'text-xl' : 'text-2xl'}`}>{value}</p>
      <p className="mt-0.5 text-sm font-medium opacity-90">{label}</p>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'مساء الخير' : h < 12 ? 'صباح الخير' : h < 17 ? 'هلا والله' : 'مساء الخير';
}

/** البطاقة الكبيرة: أقرب شي يحتاج انتباه (ضمان أو مدة استرجاع)، وإلا "كل شي بخير" */
function Hero({ warranties, settings }) {
  const threshold = settings.expiringThresholdDays ?? 30;
  const items = [];
  for (const w of warranties) {
    if (w.claimed) continue;
    const l = daysUntil(w.expiryDate);
    if (l !== null && l >= 0) items.push({ w, left: l, type: 'warranty' });
    const r = daysUntil(w.returnDeadline);
    if (r !== null && r >= 0 && r <= 3) items.push({ w, left: r, type: 'return' });
  }
  items.sort((a, b) => a.left - b.left);
  const top = items[0];
  const urgent = top && (top.type === 'return' || top.left <= threshold);

  if (!top) return null;
  const when = top.left === 0 ? 'اليوم' : `بعد ${daysLabel(top.left)}`;
  return (
    <section className={`relative overflow-hidden rounded-[32px] p-5 ${urgent ? 'bg-peach dark:bg-[#5a2e1c]' : 'bg-mint dark:bg-brand-900/60'}`}>
      <span className="absolute -bottom-8 -left-7 size-36 rounded-full bg-white/45 dark:bg-white/5" aria-hidden />
      <Link to={`/w/${top.w.id}`} className="absolute bottom-5 left-5 flex size-[88px] -rotate-6 items-center justify-center rounded-[26px] bg-white shadow-[0_10px_24px_rgba(120,60,20,0.12)] dark:bg-slate-900" aria-label={top.w.productName}>
        <ProductThumb warranty={top.w} className="size-16" iconClass="size-9" />
      </Link>
      <div className="relative flex max-w-[64%] flex-col gap-2">
        <span className={`self-start rounded-full bg-white px-3 py-1 text-xs font-bold ${urgent ? 'text-[#b23a22]' : 'text-brand-700'} dark:bg-slate-900`}>
          {urgent ? 'انتبه' : 'كل شي بخير'}
        </span>
        <h2 className="text-xl leading-snug font-extrabold text-ink dark:text-white">
          {urgent
            ? top.type === 'return'
              ? `مدة استرجاع ${top.w.productName} تخلص ${when}`
              : `ضمان ${top.w.productName} يخلص ${when}`
            : `أقرب ضمان ينتهي: ${top.w.productName} ${when}`}
        </h2>
        <p className="text-sm text-[#5c4334] dark:text-slate-300">
          {urgent ? `لو فيه أي مشكلة، راجع ${top.w.storeName || 'المتجر'} الحين` : 'ضماناتك سارية، وبننبهك قبل ما تخلص'}
        </p>
        {urgent && top.type === 'warranty' && (
          <Link to={`/w/${top.w.id}/claims/new`} className="mt-1 self-start rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-slate-50 active:scale-[0.97] dark:bg-white dark:text-ink">
            سجّل مطالبة
          </Link>
        )}
      </div>
    </section>
  );
}

function Chip({ active, children, ...props }) {
  return (
    <button
      {...props}
      className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
        active
          ? 'bg-brand-700 text-white dark:bg-brand-600'
          : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="card mt-6 flex flex-col items-center px-6 py-10 text-center">
      <div className="relative">
        <span className="absolute -inset-3 rounded-full bg-butter/50 dark:bg-amber-950/30" aria-hidden />
        <span className="relative flex size-20 rotate-[-6deg] items-center justify-center rounded-[28px] bg-mint text-brand-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          <ShieldIcon className="size-10" />
        </span>
      </div>
      <h2 className="mt-6 text-xl font-extrabold">ما أضفت أي ضمان للحين</h2>
      <p className="mt-1 text-slate-500 dark:text-slate-400">
        أضف أول فاتورة، وضماني بيحسب لك المدة وينبهك قبل ما ينتهي الضمان.
      </p>
      <Link to="/add" className="btn-primary mt-6 w-full">أضف أول ضمان</Link>
    </div>
  );
}

function BackupReminder({ neverBackedUp, onDismiss }) {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-[22px] bg-butter/60 p-3 ring-1 ring-butter dark:bg-amber-950/30 dark:ring-amber-900/50">
      <CloudIcon className="size-6 shrink-0 text-amber-800 dark:text-amber-300" />
      <Link to="/settings#backup" className="flex-1 text-sm text-ink dark:text-amber-50">
        <span className="block font-semibold">{neverBackedUp ? 'خذ نسخة احتياطية' : 'عندك تعديلات ما انحفظت في نسخة'}</span>
        <span className="block text-ink/70 dark:text-amber-100/70">عشان ما تضيع فواتيرك لو غيّرت جوالك</span>
      </Link>
      <button onClick={onDismiss} className="flex size-9 items-center justify-center rounded-full text-amber-800 dark:text-amber-300" aria-label="إخفاء التذكير">
        <XIcon className="size-5" />
      </button>
    </div>
  );
}
