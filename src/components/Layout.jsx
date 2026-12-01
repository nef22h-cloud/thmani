import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.js';
import { ClaimIcon, FamilyIcon, HomeIcon, PlusIcon, SettingsIcon } from './Icons.jsx';

export default function Layout() {
  const { pathname } = useLocation();
  // نخفي الشريط السفلي في النماذج عشان زر الحفظ يكون واضح
  const hideNav = pathname.startsWith('/add/') || pathname.endsWith('/edit') || pathname.includes('/claims/');

  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      <main className={hideNav ? 'pb-8' : 'pb-32'}>
        <div key={pathname} className="page-in">
          <Outlet />
        </div>
      </main>
      {!hideNav && <BottomNav />}
    </div>
  );
}

function BottomNav() {
  const openClaims = useLiveQuery(() => db.claims.where('status').anyOf('open', 'inProgress').count(), [], 0);
  const item = ({ isActive }) =>
    `relative flex h-12 items-center justify-center gap-1.5 justify-self-center rounded-full transition-all ${
      isActive ? 'w-16 bg-peach text-ink' : 'w-12 text-[#e9dccd] hover:text-white'
    }`;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }} aria-label="التنقل">
      <div className="mx-auto grid h-[68px] max-w-md grid-cols-5 items-center rounded-full bg-ink px-1.5 shadow-[0_12px_30px_rgba(43,33,24,0.25)] ring-1 ring-white/5 dark:bg-slate-900 dark:ring-slate-700">
        <NavLink to="/" end className={item} aria-label="الرئيسية">
          <HomeIcon className="size-[22px]" />
        </NavLink>
        <NavLink to="/claims" className={item} aria-label="المطالبات">
          <span className="relative">
            <ClaimIcon className="size-[22px]" />
            {openClaims > 0 && (
              <span className="absolute -top-2 -left-2.5 flex min-w-5 items-center justify-center rounded-full bg-[#e2553b] px-1 text-[11px] leading-5 font-bold text-white" aria-label={`${openClaims} مطالبة مفتوحة`}>
                {openClaims}
              </span>
            )}
          </span>
        </NavLink>
        <NavLink to="/add" className="flex size-[52px] items-center justify-center justify-self-center rounded-full bg-slate-50 text-ink transition active:scale-95" aria-label="إضافة ضمان">
          <PlusIcon className="size-7" />
        </NavLink>
        <NavLink to="/family" className={item} aria-label="العائلة">
          <FamilyIcon className="size-[22px]" />
        </NavLink>
        <NavLink to="/settings" className={item} aria-label="الإعدادات">
          <SettingsIcon className="size-[22px]" />
        </NavLink>
      </div>
    </nav>
  );
}
