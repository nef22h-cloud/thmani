import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import { sendFeedback } from '../services/cloud.js';

export default function Feedback() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendFeedback(message, contact);
      setDone(true);
    } catch (err) {
      setError(navigator.onLine ? 'ما قدرنا نرسل. حاول مرة ثانية.' : 'ما فيه إنترنت. حاول لما يرجع الاتصال.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="أرسل ملاحظة" back />
      <div className="px-4">
        {done ? (
          <div className="card space-y-4 p-6 text-center">
            <p className="text-4xl">🙏</p>
            <h2 className="text-lg font-bold">وصلت ملاحظتك، شكراً!</h2>
            <p className="text-slate-600 dark:text-slate-300">نقرأ كل الملاحظات ونستخدمها عشان نحسّن التطبيق.</p>
            <button className="btn-primary w-full" onClick={() => navigate(-1)}>
              رجوع
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="card space-y-4 p-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">مشكلة، اقتراح، فاتورة ما انقرأت صح؟ اكتب لنا.</p>
            <label className="block">
              <span className="label">ملاحظتك *</span>
              <textarea className="input min-h-36 py-3" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} required placeholder="اكتب هنا…" />
            </label>
            <label className="block">
              <span className="label">وسيلة تواصل (اختياري)</span>
              <input className="input" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} placeholder="إيميل أو رقم، لو تبي نرد عليك" dir="auto" />
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400">نرسل معها نوع جهازك ونسخة التطبيق بس، عشان نفهم المشكلة. لا ترسل كلمات سر أو أرقام بطاقات.</p>
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy || message.trim().length < 3}>
              {busy ? 'نرسل…' : 'أرسل'}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
