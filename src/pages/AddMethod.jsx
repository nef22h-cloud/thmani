import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import { BarcodeIcon, CameraIcon, EditIcon, QrIcon } from '../components/Icons.jsx';

const METHODS = [
  { to: '/add/qr', tone: 'bg-mint text-brand-700 dark:bg-emerald-950/60 dark:text-emerald-300', icon: QrIcon, title: 'مسح QR الفاتورة', desc: 'يقرأ بيانات الفاتورة الإلكترونية تلقائياً' },
  { to: '/add/barcode', tone: 'bg-butter text-[#6b4e00] dark:bg-amber-950/50 dark:text-amber-300', icon: BarcodeIcon, title: 'مسح باركود المنتج', desc: 'يحفظ رقم الباركود واسم المنتج' },
  { to: '/add/ocr', tone: 'bg-peach text-[#8a3b12] dark:bg-orange-950/50 dark:text-orange-300', icon: CameraIcon, title: 'تصوير الفاتورة', desc: 'صورة أو ملف PDF، ويقرأ المنتج والتاريخ والمبلغ والمتجر' },
  { to: '/add/manual', tone: 'bg-lilac text-[#5b3fb0] dark:bg-violet-950/60 dark:text-violet-300', icon: EditIcon, title: 'إدخال يدوي', desc: 'عبّي البيانات بنفسك وارفع صورة الفاتورة' },
];

export default function AddMethod() {
  return (
    <>
      <PageHeader title="إضافة ضمان" back />
      <div className="grid grid-cols-2 gap-3 px-4">
        {METHODS.map((m) => {
          const content = (
            <>
              <span className={`flex size-16 rotate-[-4deg] items-center justify-center rounded-[22px] ${m.soon ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : m.tone}`}>
                <m.icon className="size-7" />
              </span>
              <span className="mt-4 font-extrabold">{m.title}</span>
              <span className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{m.desc}</span>
              {m.soon && <span className="mt-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800">قريباً</span>}
            </>
          );
          const cls = 'card flex min-h-44 flex-col items-center p-4 text-center';
          return m.soon ? (
            <div key={m.to} className={`${cls} opacity-70`} aria-disabled="true">{content}</div>
          ) : (
            <Link key={m.to} to={m.to} className={`${cls} transition active:scale-[0.97]`}>{content}</Link>
          );
        })}
      </div>
    </>
  );
}
