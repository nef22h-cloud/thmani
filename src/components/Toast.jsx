export default function Toast({ message, tone = 'error' }) {
  if (!message) return null;
  const cls = tone === 'error' ? 'bg-[#c2412d]' : 'bg-ink dark:bg-slate-800';
  return (
    <div className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md" role="status" aria-live="polite" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
      <p className={`${cls} rounded-full px-5 py-3 text-center font-medium text-white shadow-lg`}>{message}</p>
    </div>
  );
}
