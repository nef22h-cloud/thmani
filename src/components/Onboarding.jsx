import { createPortal } from 'react-dom';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BellIcon, CameraIcon, FamilyIcon } from './Icons.jsx';

const KEY = 'damani-onboarded';

/** يظهر مرة وحدة بس، لجهاز جديد ما فيه ضمانات ولا حساب. المفتاح في localStorage عشان يبقى بعد مسح البيانات عند الخروج */
export function needsOnboarding() {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function markOnboarded() {
  try {
    localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    /* وضع خاص: نكمل عادي */
  }
}

// ملاحظة الآيفون تظهر بس على آيفون/آيباد وقبل التثبيت على الشاشة الرئيسية
const iosNotInstalled = () => {
  try {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;
  } catch {
    return false;
  }
};

const SLIDES = [
  {
    icon: CameraIcon,
    tone: 'bg-peach text-[#8a3b12]',
    title: 'صوّر فاتورتك وخلاص',
    text: 'امسح QR الفاتورة أو صوّرها أو ارفع ملف PDF، وضماني يقرأ المنتج والمتجر والتاريخ والمبلغ بنفسه.',
  },
  {
    icon: BellIcon,
    tone: 'bg-butter text-[#6b4e00]',
    title: 'نذكّرك قبل ما يخلص',
    text: 'نحسب لك مدة كل ضمان وننبهك قبل ما ينتهي، عشان تلحق تصلّح أو تبدّل وأنت ضامن حقك.',
    note: 'على الآيفون: من Safari اضغط مشاركة ← «إضافة إلى الشاشة الرئيسية» عشان توصلك التنبيهات.',
  },
  {
    icon: FamilyIcon,
    tone: 'bg-lilac text-[#5b3fb0]',
    title: 'ضمانات البيت مع أهلك',
    text: 'سجّل حساب وشارك ضمانات الثلاجة والمكيف والغسالة مع العائلة. الكل يشوفها وتوصلهم تنبيهاتها.',
  },
];

export default function Onboarding({ onDone }) {
  const [i, setI] = useState(0);
  const navigate = useNavigate();
  const last = i === SLIDES.length - 1;
  const s = SLIDES[i];

  function finish(to) {
    markOnboarded();
    onDone();
    if (to) navigate(to);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.5rem)' }}
      role="dialog"
      aria-modal="true"
      aria-label="مرحباً بك في ضماني"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6">
        <div className="flex justify-start">
          {!last && (
            <button onClick={() => finish()} className="min-h-11 rounded-full px-4 text-sm font-bold text-slate-500 dark:text-slate-400">
              تخطّي
            </button>
          )}
        </div>

        <div key={i} className="slide-in flex flex-1 flex-col items-center justify-center text-center">
          <div className="relative mb-10">
            <span className="absolute -inset-6 rounded-full bg-slate-100 dark:bg-slate-900" aria-hidden />
            <span className={`relative flex size-36 rotate-[-6deg] items-center justify-center rounded-[40px] shadow-[0_18px_40px_rgba(43,33,24,0.12)] ${s.tone}`}>
              <s.icon className="size-16" />
            </span>
          </div>
          <h2 className="text-2xl font-extrabold">{s.title}</h2>
          <p className="mt-3 text-lg leading-relaxed text-slate-600 dark:text-slate-300">{s.text}</p>
          {s.note && iosNotInstalled() && <p className="mt-4 rounded-2xl bg-mint/70 px-4 py-2.5 text-sm text-brand-700 dark:bg-emerald-950/40 dark:text-emerald-300">{s.note}</p>}
        </div>

        <div className="mb-6 flex justify-center gap-2" aria-hidden>
          {SLIDES.map((_, n) => (
            <span key={n} className={`h-2 rounded-full transition-all ${n === i ? 'w-7 bg-brand-700 dark:bg-brand-500' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
          ))}
        </div>

        {last ? (
          <>
            <button onClick={() => finish('/add')} className="btn-primary w-full">
              أضف أول ضمان
            </button>
            <Link to="/settings" onClick={() => finish()} className="mt-3 block min-h-11 py-2.5 text-center font-bold text-brand-700 dark:text-brand-300">
              عندي حساب، سجّل دخول
            </Link>
          </>
        ) : (
          <>
            <button onClick={() => setI(i + 1)} className="btn-primary w-full">
              التالي
            </button>
            <div className="mt-3 min-h-11" />
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
