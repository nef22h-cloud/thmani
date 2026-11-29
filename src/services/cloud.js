// الاتصال بـ Supabase (الحساب والمزامنة). المفتاح هنا "عام" (publishable) ومصمم يكون داخل التطبيق؛
// الحماية الفعلية من صلاحيات قاعدة البيانات (كل مستخدم يشوف بياناته بس).

export const SUPABASE_URL = 'https://dxadqbjafugjiwmmamoa.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_cYU4egLmWqOjxKEscMgFCA_t-rZdtv6';
const STORAGE_KEY = 'damani-auth';

let clientPromise;
/** نحمّل المكتبة عند الحاجة بس (ما تثقّل فتح التطبيق) */
export function getCloud() {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: STORAGE_KEY },
    })
  );
  return clientPromise;
}

/** هل فيه جلسة محفوظة؟ (بدون تحميل المكتبة) */
export function hasStoredSession() {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export async function getSession() {
  if (!hasStoredSession()) return null;
  const sb = await getCloud();
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function sendLoginCode(email) {
  const sb = await getCloud();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw friendly(error);
}

export async function verifyLoginCode(email, token) {
  const sb = await getCloud();
  const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw friendly(error);
  return data.session;
}

export async function signOutCloud() {
  const sb = await getCloud();
  await sb.auth.signOut({ scope: 'local' });
}

export async function onAuthChange(cb) {
  const sb = await getCloud();
  const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session));
  return () => data.subscription.unsubscribe();
}

function friendly(error) {
  const m = String(error?.message ?? '');
  const e = new Error(
    /rate limit|too many|security purposes/i.test(m)
      ? 'طلبت رموز كثيرة. انتظر شوي (حتى ساعة) وحاول مرة ثانية.'
      : /expired|invalid/i.test(m)
        ? 'الرمز غلط أو انتهت صلاحيته. اطلب رمز جديد.'
        : /email/i.test(m) && /valid/i.test(m)
          ? 'الإيميل غير صحيح.'
          : !navigator.onLine
            ? 'ما فيه إنترنت.'
            : 'صار خطأ في الاتصال. حاول مرة ثانية.'
  );
  e.cause = error;
  return e;
}
