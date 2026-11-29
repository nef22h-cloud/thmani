import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';

const UPDATED = '29 نوفمبر 2026';

/** سياسة الخصوصية (بلغة بسيطة) */
export default function Privacy() {
  return (
    <>
      <PageHeader title="سياسة الخصوصية" back />
      <article className="space-y-4 px-4 pb-8 leading-7">
        <p className="text-sm text-slate-500 dark:text-slate-400">آخر تحديث: {UPDATED}</p>

        <Section title="باختصار">
          <ul className="list-disc space-y-1 ps-5">
            <li>بياناتك لك. ما نبيعها ولا نعرض إعلانات ولا نشاركها مع أحد للتسويق.</li>
            <li>بدون حساب: كل شي محفوظ في جهازك بس.</li>
            <li>مع حساب: نسخة من بياناتك تنحفظ في السحابة عشان المزامنة، ومحمية بحيث ما يشوفها مستخدم ثاني.</li>
            <li>تقدر تحذف حسابك وكل بياناتك من السحابة بنفسك في أي وقت.</li>
          </ul>
        </Section>

        <Section title="وش البيانات اللي نحفظها؟">
          <ul className="list-disc space-y-1 ps-5">
            <li>بيانات الضمانات اللي تدخلها: اسم المنتج والمتجر والتاريخ والسعر والرقم التسلسلي والملاحظات وغيرها.</li>
            <li>الصور اللي تضيفها: الفواتير وبطاقات الضمان وصور المنتجات والمطالبات. الفواتير ممكن يكون فيها اسمك وعنوانك.</li>
            <li>سجل المطالبات.</li>
            <li>لو سجّلت حساب: إيميلك وكلمة السر (محفوظة مشفّرة ولا نقدر نشوفها).</li>
            <li>لو فعّلت تنبيهات السيرفر: عنوان اشتراك الإشعارات الخاص بجهازك وأيام التنبيه اللي اخترتها.</li>
            <li>لو أرسلت ملاحظة: نص الملاحظة ووسيلة التواصل لو كتبتها، ونوع جهازك ونسخة التطبيق.</li>
          </ul>
        </Section>

        <Section title="وين تنحفظ؟">
          <ul className="list-disc space-y-1 ps-5">
            <li>
              <strong>في جهازك:</strong> كل البيانات تنحفظ في متصفح جهازك. لو مسحت بيانات المتصفح أو حذفت التطبيق تنمسح، فخذ نسخة احتياطية.
            </li>
            <li>
              <strong>في السحابة (لو عندك حساب):</strong> عند خدمة Supabase، وخوادمها في اليابان (طوكيو). كل مستخدم يقدر يوصل لبياناته بس، والاتصال مشفّر.
            </li>
            <li>
              <strong>صاحب التطبيق:</strong> مثل أي خدمة سحابية، صاحب التطبيق تقنياً يقدر يوصل لقاعدة البيانات من لوحة التحكم. ما نطّلع على بياناتك إلا لو طلبت مساعدة أو لسبب قانوني.
            </li>
          </ul>
        </Section>

        <Section title="خدمات خارجية يستخدمها التطبيق">
          <ul className="list-disc space-y-1 ps-5">
            <li>GitHub Pages: استضافة ملفات التطبيق.</li>
            <li>Supabase: الحسابات والمزامنة والتنبيهات من السيرفر.</li>
            <li>Google Fonts: تحميل خط التطبيق.</li>
            <li>jsDelivr: تحميل قارئ النص (OCR) أول مرة. قراءة الفاتورة نفسها تصير داخل جهازك ولا ترسل صورتها لأي مكان.</li>
            <li>Open Food Facts و Open Products Facts: نرسل لهم رقم الباركود بس (بدون أي بيانات عنك) عشان نجيب اسم المنتج.</li>
            <li>خدمة الإشعارات في جهازك (Apple أو Google): توصيل التنبيهات.</li>
          </ul>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">هذي الخدمات ممكن تشوف عنوان IP حق جهازك مثل أي موقع.</p>
        </Section>

        <Section title="حقوقك">
          <ul className="list-disc space-y-1 ps-5">
            <li>
              <strong>الوصول والنقل:</strong> تقدر تصدّر كل بياناتك (نسخة احتياطية أو جدول Excel) من الإعدادات.
            </li>
            <li>
              <strong>التعديل:</strong> تعدّل أي ضمان أو مطالبة في أي وقت.
            </li>
            <li>
              <strong>الحذف:</strong> الإعدادات ← الحساب والمزامنة ← «حذف حسابي» يحذف حسابك وكل بياناتك وصورك من السحابة نهائياً.
            </li>
          </ul>
        </Section>

        <Section title="الأمان">
          <p>
            الاتصال بالسحابة مشفّر، وكل مستخدم معزول عن غيره بصلاحيات قاعدة البيانات. تقدر تقفل التطبيق برمز أو بصمة، وتشفّر النسخة الاحتياطية بكلمة سر. البيانات في جهازك
            نفسه مو مشفّرة، فاحمِ جهازك برمز.
          </p>
        </Section>

        <Section title="التواصل">
          <p>
            أي سؤال أو طلب بخصوص بياناتك، أرسله من{' '}
            <Link to="/feedback" className="font-medium text-brand-700 underline dark:text-brand-400">
              أرسل ملاحظة
            </Link>
            {' '}داخل التطبيق.
          </p>
        </Section>
      </article>
    </>
  );
}

function Section({ title, children }) {
  return (
    <section className="card p-4">
      <h2 className="mb-2 font-bold">{title}</h2>
      {children}
    </section>
  );
}
