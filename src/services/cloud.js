// الاتصال بـ Supabase (الحساب والمزامنة). المفتاح هنا "عام" (publishable) ومصمم يكون داخل التطبيق؛
// الحماية الفعلية من صلاحيات قاعدة البيانات (كل مستخدم يشوف بياناته بس).

export const SUPABASE_URL = 'https://dxadqbjafugjiwmmamoa.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_cYU4egLmWqOjxKEscMgFCA_t-rZdtv6';
const STORAGE_KEY = 'damani-auth';
/** مفتاح Cloudflare Turnstile العام (فاضي = بدون Captcha) */
export const TURNSTILE_SITE_KEY = '0x4AAAAAAGYu5HZoCccT0gwl';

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

const appUrl = () => new URL(import.meta.env.BASE_URL, location.origin).href;

/** حساب جديد. يرجع { session } لو دخل مباشرة، أو { needsConfirm: true } لو لازم يأكد الإيميل */
export async function signUp(email, password, captchaToken) {
  const sb = await getCloud();
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${appUrl()}settings`, captchaToken } });
  if (error) throw friendly(error);
  // إيميل مسجّل من قبل: Supabase يرجع مستخدم بدون هويات
  if (data.user && !data.user.identities?.length) throw new Error('هذا الإيميل مسجّل من قبل. اختر "عندي حساب".');
  return data.session ? { session: data.session } : { needsConfirm: true };
}

export async function signIn(email, password, captchaToken) {
  const sb = await getCloud();
  const { data, error } = await sb.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error) throw friendly(error);
  return data.session;
}

/** رابط إعادة تعيين كلمة السر (يفتح التطبيق على صفحة كلمة سر جديدة) */
export async function sendPasswordReset(email, captchaToken) {
  const sb = await getCloud();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${appUrl()}settings`, captchaToken });
  if (error) throw friendly(error);
}

export async function updatePassword(password) {
  const sb = await getCloud();
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw friendly(error);
}

/** لو التطبيق انفتح من رابط إيميل (تأكيد/استرجاع كلمة سر): نسجّل الجلسة من الرابط */
export async function consumeAuthRedirect() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  if (!hash.get('access_token') && !query.get('code')) return null;
  const sb = await getCloud();
  let type = hash.get('type');
  if (hash.get('access_token')) {
    const { error } = await sb.auth.setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') });
    if (error) throw friendly(error);
  } else {
    const { error } = await sb.auth.exchangeCodeForSession(query.get('code'));
    if (error) throw friendly(error);
  }
  history.replaceState(null, '', location.pathname);
  return type || 'signin';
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
    /captcha/i.test(m)
      ? 'ما اكتمل التحقق إنك إنسان. انتظر ثانية وحاول مرة ثانية.'
      : /sending .*email|error sending/i.test(m)
      ? 'ما قدرنا نرسل الإيميل الحين (مشكلة في خدمة الإيميل). حاول بعد شوي.'
      : /invalid login credentials/i.test(m)
      ? 'الإيميل أو كلمة السر غلط.'
      : /email not confirmed/i.test(m)
        ? 'لازم تأكد إيميلك أول: افتح الإيميل اللي وصلك واضغط الرابط.'
        : /already registered|already exists/i.test(m)
          ? 'هذا الإيميل مسجّل من قبل. اختر "عندي حساب".'
          : /password/i.test(m) && /(6|characters|short|weak)/i.test(m)
            ? 'كلمة السر ضعيفة. استخدم 8 حروف أو أكثر.'
            : /rate limit|too many|security purposes/i.test(m)
              ? 'محاولات كثيرة. انتظر شوي وحاول مرة ثانية.'
              : /email/i.test(m) && /valid/i.test(m)
                ? 'الإيميل غير صحيح.'
                : !navigator.onLine
                  ? 'ما فيه إنترنت.'
                  : 'صار خطأ في الاتصال. حاول مرة ثانية.'
  );
  e.cause = error;
  return e;
}

/**
 * حذف الحساب نهائياً: نتأكد من كلمة السر، نحذف الصور من التخزين، وبعدين الحساب وكل سجلاته.
 */
export async function deleteAccount(password, captchaToken) {
  const sb = await getCloud();
  const { data: s } = await sb.auth.getSession();
  const user = s.session?.user;
  if (!user) throw new Error('لازم تكون مسجّل دخول.');
  const { error: authError } = await sb.auth.signInWithPassword({ email: user.email, password, options: { captchaToken } });
  if (authError) throw new Error('كلمة السر غلط.');
  // الصور (التخزين ما ينحذف تلقائياً مع الحساب)
  for (;;) {
    const { data: files, error } = await sb.storage.from('images').list(user.id, { limit: 100 });
    if (error || !files?.length) break;
    const { error: rmError } = await sb.storage.from('images').remove(files.map((f) => `${user.id}/${f.name}`));
    if (rmError) throw friendly(rmError);
    if (files.length < 100) break;
  }
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw friendly(error);
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
}

/** إرسال ملاحظة أو اقتراح (توصل لصاحب التطبيق في لوحة Supabase) */
export async function sendFeedback(message, contact) {
  const sb = await getCloud();
  const { error } = await sb.from('feedback').insert({
    message: message.trim(),
    contact: contact?.trim() || null,
    meta: { version: '1.0', ua: navigator.userAgent.slice(0, 200), standalone: matchMedia('(display-mode: standalone)').matches },
  });
  if (error) throw friendly(error);
}
