import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../services/cloud.js';

// Cloudflare Turnstile: تحقق إنك إنسان بالخلفية (المستخدم ما يشوف شي غالباً). يشتغل بس لو فيه مفتاح.
let scriptPromise;
function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('captcha-load'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export const captchaEnabled = Boolean(TURNSTILE_SITE_KEY);

/**
 * onToken(token|null). onUnavailable(): التحقق ما اشتغل (نت/حجب) — نخلي السيرفر يقرر بدل ما نقفل الزر.
 * غيّر key عشان تعيد التحقق بعد كل محاولة (الرمز يُستخدم مرة وحدة)
 */
export default function Captcha({ onToken, onUnavailable }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!captchaEnabled) return;
    let id;
    let cancelled = false;
    loadScript()
      .then((ts) => {
        if (cancelled || !ref.current) return;
        id = ts.render(ref.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: 'ar',
          theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
          size: 'flexible',
          // مخفي: يتحقق بالخلفية، وما يطلع للمستخدم إلا لو Cloudflare شك إنه برنامج آلي
          appearance: 'interaction-only',
          callback: (t) => {
            clearTimeout(timer);
            onToken(t);
          },
          'expired-callback': () => onToken(null),
          'error-callback': () => {
            onToken(null);
            onUnavailable?.();
          },
        });
      })
      .catch(() => {
        onToken(null);
        onUnavailable?.();
      });
    // لو ما طلع رمز خلال 20 ثانية نعتبره ما يشتغل
    const timer = setTimeout(() => onUnavailable?.(), 20000);
    return () => {
      clearTimeout(timer);
      cancelled = true;
      if (id != null) window.turnstile?.remove(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!captchaEnabled) return null;
  return <div ref={ref} />;
}
