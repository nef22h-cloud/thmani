// حلقة المتبقي (بدل الشريط) — ألوان حسب الحالة
const TONES = {
  green: 'text-brand-600 dark:text-brand-300',
  yellow: 'text-[#e8a317]',
  red: 'text-[#e2553b]',
  muted: 'text-slate-300 dark:text-slate-600',
};

export default function ProgressRing({ ratio = 0, level = 'green', size = 44, stroke = 5, children, label = 'المتبقي من الضمان' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, ratio));
  const dash = pct > 0 ? Math.max(c * pct, stroke) : 0;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-100 dark:stroke-slate-800" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={`transition-all duration-700 ${TONES[level] ?? TONES.green}`}
        />
      </svg>
      {children && <span className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">{children}</span>}
    </span>
  );
}
