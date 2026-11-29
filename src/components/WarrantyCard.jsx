import { Link } from 'react-router-dom';
import ProgressRing from './ProgressRing.jsx';
import ProductThumb from './ProductThumb.jsx';
import { FamilyIcon } from './Icons.jsx';
import StatusBadge from './StatusBadge.jsx';
import { daysLabel } from '../lib/dates.js';
import { activeExtras, daysUntil, getStatus, remainingRatio, urgencyLevel } from '../lib/warranty.js';

export default function WarrantyCard({ warranty: w, settings }) {
  const status = getStatus(w, settings);
  const left = daysUntil(w.expiryDate);
  const level = status === 'claimed' || status === 'expired' ? 'muted' : urgencyLevel(left, settings.expiringThresholdDays);
  const returnLeft = daysUntil(w.returnDeadline);
  const extras = activeExtras(w);
  const sub = [status === 'claimed' ? 'تم استخدامه في مطالبة' : remainingText(left), w.storeName].filter(Boolean).join(' · ');

  return (
    <Link to={`/w/${w.id}`} className="card flex flex-col gap-2 p-3 transition active:scale-[0.98]">
      <div className="flex items-center gap-3">
        <ProductThumb warranty={w} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 truncate text-base font-bold">
            {w.householdId && <FamilyIcon className="size-4 shrink-0 text-violet-600 dark:text-violet-300" aria-label="مشترك مع العائلة" />}
            <span className="truncate">{w.productName}</span>
          </h3>
          <p className={`mt-0.5 truncate text-sm ${level === 'red' ? 'font-bold text-[#c2410c] dark:text-[#ffb59f]' : 'text-slate-500 dark:text-slate-400'}`}>{sub}</p>
        </div>
        {status === 'claimed' || status === 'partial' ? (
          <StatusBadge status={status} />
        ) : (
          <ProgressRing ratio={remainingRatio(w)} level={level} />
        )}
      </div>
      {((returnLeft !== null && returnLeft >= 0) || extras.length > 0) && status !== 'claimed' && (
        <div className="flex flex-wrap gap-1.5 ps-[68px]">
          {returnLeft !== null && returnLeft >= 0 && (
            <span className="rounded-full bg-lilac px-2.5 py-0.5 text-xs font-bold text-[#4a3a8c] dark:bg-[#4a3a8c]/35 dark:text-[#cbbdff]">
              الاسترجاع: {returnLeft === 0 ? 'آخر يوم' : `باقي ${daysLabel(returnLeft)}`}
            </span>
          )}
          {extras.map((e) => (
            <span key={e.id} className="rounded-full bg-mint px-2.5 py-0.5 text-xs font-bold text-brand-800 dark:bg-brand-700/30 dark:text-brand-200">
              {e.name}: {remainingText(daysUntil(e.expiryDate))}
            </span>
          ))}
        </div>
      )}
    </Link>
  );
}

export function remainingText(left) {
  if (left === null) return 'بدون ضمان';
  if (left < 0) return `انتهى قبل ${daysLabel(left)}`;
  if (left === 0) return 'ينتهي اليوم';
  // المدد الطويلة (ضمان قطع 10 سنين) بالسنين أوضح من آلاف الأيام
  if (left >= 730) {
    const y = Math.floor(left / 365.25);
    return `باقي ${y === 2 ? 'سنتين' : y <= 10 ? `${y} سنوات` : `${y} سنة`}${left - y * 365.25 >= 30 ? ' وأكثر' : ''}`;
  }
  return `باقي ${daysLabel(left)}`;
}
