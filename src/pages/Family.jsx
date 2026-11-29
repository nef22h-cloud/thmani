import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import PageHeader from '../components/PageHeader.jsx';
import FamilyCard from '../components/FamilyCard.jsx';
import WarrantyCard from '../components/WarrantyCard.jsx';
import { listWarranties } from '../db/warrantyRepo.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { sortByExpiry } from '../lib/warranty.js';

/** صفحة العائلة: العائلة وأعضاؤها + ضمانات البيت المشتركة */
export default function Family() {
  const { settings } = useSettings();
  const warranties = useLiveQuery(listWarranties, []);
  const shared = useMemo(() => sortByExpiry((warranties ?? []).filter((w) => w.householdId), settings), [warranties, settings]);

  return (
    <>
      <PageHeader title="العائلة" />
      <div className="space-y-4 px-4">
        <FamilyCard />
        {settings.family && (
          <section className="space-y-3">
            <h2 className="font-bold">ضمانات البيت ({shared.length})</h2>
            {shared.length === 0 ? (
              <p className="card p-4 text-sm text-slate-500 dark:text-slate-400">ما فيه ضمانات مشتركة للحين. افتح أي ضمان ← تعديل ← فعّل «🏠 شارك مع العائلة».</p>
            ) : (
              shared.map((w) => <WarrantyCard key={w.id} warranty={w} settings={settings} />)
            )}
          </section>
        )}
      </div>
    </>
  );
}
