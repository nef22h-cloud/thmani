import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.js';
import { useObjectURL } from '../hooks/useObjectURL.js';
import CategoryIcon from './CategoryIcon.jsx';

/** صورة المنتج لو موجودة، وإلا أيقونة التصنيف */
export default function ProductThumb({ warranty, className = 'size-14', iconClass = 'size-7' }) {
  const img = useLiveQuery(
    () => db.images.where('warrantyId').equals(warranty.id).filter((i) => i.kind === 'product').first(),
    [warranty.id]
  );
  const url = useObjectURL(img?.blob);
  if (url) return <img src={url} alt="" className={`shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-slate-900 ${className}`} />;
  return <CategoryIcon id={warranty.category} className={className} iconClass={iconClass} />;
}
