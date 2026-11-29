// أيقونات التصنيفات (مرسومة بدل الإيموجي)، ولكل تصنيف لونه

const ICONS = {
  electronics: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8" />
    </>
  ),
  appliances: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <circle cx="12" cy="13" r="4.2" />
      <path d="M7 6.5h2M15 6.5h2" />
    </>
  ),
  phones: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  furniture: (
    <>
      <path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" />
      <path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z" />
      <path d="M6 18v2M18 18v2" />
    </>
  ),
  cars: (
    <>
      <path d="M5 16V11l2-5h10l2 5v5" />
      <path d="M3 16h18v3H3z" />
      <circle cx="7.5" cy="13.5" r="1" />
      <circle cx="16.5" cy="13.5" r="1" />
    </>
  ),
  other: (
    <>
      <path d="M3 8 12 3l9 5v8l-9 5-9-5z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </>
  ),
};

/** الألوان: خلفية فاتحة + رسم داكن (وعكسها في الوضع الليلي) */
export const CATEGORY_TONES = {
  electronics: 'bg-[#ffe2d3] text-[#b23a22] dark:bg-[#b23a22]/25 dark:text-[#ffb59f]',
  appliances: 'bg-mint text-brand-700 dark:bg-brand-700/30 dark:text-brand-200',
  phones: 'bg-lilac text-[#4a3a8c] dark:bg-[#4a3a8c]/35 dark:text-[#cbbdff]',
  furniture: 'bg-butter text-[#6b4e00] dark:bg-[#6b4e00]/35 dark:text-[#ffe08a]',
  cars: 'bg-[#dcebff] text-[#1e4e8c] dark:bg-[#1e4e8c]/35 dark:text-[#a9cbff]',
  other: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export default function CategoryIcon({ id, className = 'size-14', iconClass = 'size-7', round = true }) {
  const key = ICONS[id] ? id : 'other';
  return (
    <span className={`flex shrink-0 items-center justify-center ${round ? 'rounded-full' : 'rounded-2xl'} ${CATEGORY_TONES[key]} ${className}`} aria-hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
        {ICONS[key]}
      </svg>
    </span>
  );
}
