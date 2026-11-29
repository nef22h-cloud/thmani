// تسجيل أخطاء التطبيق في Supabase (جدول client_errors) عشان صاحب التطبيق يعرف عنها.
// ما نرسل أي بيانات شخصية: نص الخطأ، مكانه في الكود، الصفحة (بدون استعلامات)، النسخة، ونوع الجهاز.

import { SUPABASE_KEY, SUPABASE_URL } from './cloud.js';

const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const MAX_PER_SESSION = 8;
const seen = new Set();
let sent = 0;

// أخطاء ما تفيد (من المتصفح أو انقطاع النت)
const IGNORE = /ResizeObserver loop|Load failed|Failed to fetch|NetworkError|AbortError|cancelled|The user aborted|Script error\.?$|NotAllowedError/i;

/** يحذف أي شي يشبه إيميل أو أرقام طويلة من النص (احتياط) */
function scrub(s) {
  return String(s ?? '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/\b\d{8,}\b/g, '[num]');
}

export function reportError(error, context = '') {
  try {
    const message = scrub(`${context ? `${context}: ` : ''}${error?.message ?? error}`).slice(0, 500);
    if (!message || IGNORE.test(message) || !navigator.onLine) return;
    if (import.meta.env.DEV) return;
    const key = message.slice(0, 120);
    if (seen.has(key) || sent >= MAX_PER_SESSION) return;
    seen.add(key);
    sent++;
    fetch(`${SUPABASE_URL}/rest/v1/client_errors`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        message,
        stack: scrub(error?.stack ?? '').slice(0, 4000) || null,
        path: location.pathname.slice(0, 200),
        version: VERSION,
        ua: navigator.userAgent.slice(0, 300),
      }),
    }).catch(() => {});
  } catch {
    /* التسجيل نفسه ما لازم يخرّب شي */
  }
}

export function initErrorReporting() {
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
}
