import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import PageHeader from '../components/PageHeader.jsx';
import ClaimItem from '../components/ClaimItem.jsx';
import { ClaimIcon } from '../components/Icons.jsx';
import { listClaims } from '../db/claimRepo.js';
import { listWarranties } from '../db/warrantyRepo.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { isClaimOpen, sortClaims } from '../lib/claims.js';
import { formatMoney } from '../lib/format.js';

const FILTERS = [
  ['all', 'الكل'],
  ['open', 'المفتوحة'],
  ['closed', 'المغلقة'],
];

export default function Claims() {
  const { settings } = useSettings();
  const claims = useLiveQuery(listClaims, []);
  const warranties = useLiveQuery(listWarranties, []);
  const [filter, setFilter] = useState('all');

  const names = useMemo(() => new Map((warranties ?? []).map((w) => [w.id, w.productName])), [warranties]);
  const list = useMemo(() => {
    const all = sortClaims(claims ?? []);
    if (filter === 'open') return all.filter(isClaimOpen);
    if (filter === 'closed') return all.filter((c) => !isClaimOpen(c));
    return all;
  }, [claims, filter]);

  if (claims === undefined || warranties === undefined) return null;

  const open = claims.filter(isClaimOpen).length;
  const resolved = claims.filter((c) => c.status === 'resolved').length;
  const cost = claims.reduce((s, c) => s + (c.cost ?? 0), 0);

  return (
    <>
      <PageHeader title="سجل المطالبات" />
      <div className="space-y-4 px-4">
        {claims.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <span className="mb-5 flex size-20 rotate-[-6deg] items-center justify-center rounded-[28px] bg-lilac text-[#5b3fb0] dark:bg-violet-950/60 dark:text-violet-300">
              <ClaimIcon className="size-10" />
            </span>
            <h2 className="text-xl font-extrabold">ما فيه مطالبات</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              لما يخرب جهاز وتروح للمتجر أو الوكيل، افتح الضمان من الرئيسية واضغط <strong>«سجّل مطالبة»</strong> عشان تتابعها هنا.
            </p>
            <Link to="/" className="btn-secondary mt-5">
              اختر ضمان
            </Link>
          </div>
        ) : (
          <>
            <section className="grid grid-cols-3 gap-3">
              <Stat label="مفتوحة" value={open} className="bg-butter text-[#6b4e00] dark:bg-amber-950/40 dark:text-amber-200" />
              <Stat label="انحلّت" value={resolved} className="bg-mint text-brand-700 dark:bg-emerald-950/40 dark:text-emerald-200" />
              <Stat label="دفعت (ر.س)" value={formatMoney(cost).replace(' ر.س', '')} className="bg-lilac text-[#4a3391] dark:bg-violet-950/40 dark:text-violet-200" />
            </section>
            <div className="flex gap-2">
              {FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  aria-pressed={filter === id}
                  className={`min-h-10 rounded-full px-4 text-sm font-medium transition ${filter === id ? 'bg-brand-700 text-white dark:bg-brand-600' : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <p className="py-8 text-center text-slate-500">ما فيه مطالبات بهذا التصنيف</p>
            ) : (
              <section className="card divide-y divide-slate-100 overflow-hidden dark:divide-slate-800">
                {list.map((c) => (
                  <ClaimItem key={c.id} claim={c} product={names.get(c.warrantyId) ?? 'ضمان محذوف'} hijri={settings.showHijri} />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, className = '' }) {
  return (
    <div className={`rounded-3xl px-3.5 py-3 ${className}`}>
      <p className="num text-2xl leading-tight font-extrabold">{value}</p>
      <p className="mt-0.5 text-sm font-medium opacity-90">{label}</p>
    </div>
  );
}
