import { createPortal } from 'react-dom';
import { useMemo } from 'react';

const COLORS = ['#ffd3b8', '#ffe7a3', '#ddf3e8', '#e9e1ff', '#1f6f5c', '#f4a261'];

/** احتفال بأول ضمان: قصاصات ملوّنة + بطاقة تهنئة */
export default function Celebration({ onClose }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 42 }, (_, n) => ({
        left: `${Math.random() * 100}%`,
        bg: COLORS[n % COLORS.length],
        style: {
          '--dx': `${(Math.random() - 0.5) * 120}px`,
          '--rot': `${360 + Math.random() * 540}deg`,
          '--dur': `${2.2 + Math.random() * 1.6}s`,
          '--delay': `${Math.random() * 0.5}s`,
        },
      })),
    []
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-6 backdrop-blur-[2px]" onClick={onClose} role="dialog" aria-modal="true" aria-label="تم حفظ أول ضمان">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {pieces.map((p, n) => (
          <span key={n} className="confetti-piece" style={{ left: p.left, background: p.bg, ...p.style }} />
        ))}
      </div>
      <div className="pop-in card relative w-full max-w-sm p-6 text-center" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-mint text-4xl" aria-hidden>
          🎉
        </span>
        <h2 className="mt-4 text-xl font-extrabold">أول ضمان صار بأمان!</h2>
        <p className="mt-2 text-slate-600 dark:text-slate-300">من اليوم ما تحتاج تدوّر على الفاتورة. بنذكّرك قبل ما يخلص الضمان.</p>
        <button onClick={onClose} className="btn-primary mt-6 w-full">
          تمام
        </button>
      </div>
    </div>,
    document.body
  );
}
