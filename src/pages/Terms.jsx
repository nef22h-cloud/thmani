import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';

const UPDATED = '29 نوفمبر 2026';

/** شروط الاستخدام (بلغة بسيطة) */
export default function Terms() {
  return (
    <>
      <PageHeader title="شروط الاستخدام" back />
      <article className="space-y-4 px-4 pb-8 leading-7">
        <p className="text-sm text-slate-500 dark:text-slate-400">آخر تحديث: {UPDATED}</p>

        <Section title="وش هو ضماني؟">
          <p>تطبيق مجاني يساعدك تحفظ فواتيرك وضماناتك، ويذكّرك قبل ما تنتهي. باستخدامك للتطبيق توافق على هذي الشروط.</p>
        </Section>

        <Section title="التطبيق أداة تذكير ومساعدة">
          <ul className="list-disc space-y-1 ps-5">
            <li>القرار في قبول الضمان أو الاسترجاع يرجع للمتجر أو الوكيل وشروطهم، وليس للتطبيق.</li>
            <li>التواريخ والمدد اللي يحسبها التطبيق مبنية على البيانات اللي تدخلها أنت. راجعها مع فاتورتك وبطاقة الضمان.</li>
            <li>قراءة الفواتير تلقائياً (QR، صورة، PDF) ممكن تغلط. راجع الحقول المعبّأة تلقائياً قبل الحفظ.</li>
            <li>التنبيهات ممكن تتأخر أو ما توصل لأسباب تقنية (الجهاز، الإنترنت، إعدادات النظام). لا تعتمد عليها بالكامل في المواعيد المهمة.</li>
          </ul>
        </Section>

        <Section title="احتفظ بالأصل">
          <p>احتفظ بالفاتورة الأصلية وبطاقة الضمان. الصور في التطبيق نسخة للمساعدة، وبعض المتاجر تطلب الأصل.</p>
        </Section>

        <Section title="حسابك وبياناتك">
          <ul className="list-disc space-y-1 ps-5">
            <li>أنت مسؤول عن صحة البيانات اللي تدخلها، وعن حماية كلمة السر والجهاز.</li>
            <li>بياناتك لك. تقدر تصدّرها أو تحذفها في أي وقت (شوف سياسة الخصوصية).</li>
            <li>خذ نسخة احتياطية بين فترة وثانية، خصوصاً لو ما تستخدم الحساب السحابي.</li>
          </ul>
        </Section>

        <Section title="الاستخدام المقبول">
          <p>لا تستخدم التطبيق لرفع محتوى مخالف للأنظمة أو لا يخصك، ولا تحاول تخترقه أو تعطّله أو تسجّل حسابات وهمية. نقدر نوقف أي حساب يخالف هذا.</p>
        </Section>

        <Section title="الخدمة كما هي">
          <p>
            التطبيق مقدّم «كما هو» بدون ضمانات. نسعى إنه يشتغل بشكل سليم ومستمر، لكن ما نضمن إنه يكون خالي من الأخطاء أو متاح دائماً، ولا نتحمّل أي خسارة ناتجة عن
            الاعتماد عليه أو فقدان بيانات. ممكن نغيّر أو نوقف أي ميزة، ونبلغك في التطبيق لو كان التغيير مهم.
          </p>
        </Section>

        <Section title="تحديث الشروط">
          <p>ممكن نحدّث هذي الشروط، ونكتب تاريخ آخر تحديث فوق. استمرارك في استخدام التطبيق بعد التحديث يعني موافقتك عليه.</p>
        </Section>

        <Section title="التواصل">
          <p>
            أي سؤال، أرسله من{' '}
            <Link to="/feedback" className="font-medium text-brand-700 underline dark:text-brand-400">
              أرسل ملاحظة
            </Link>
            . وشوف بعد{' '}
            <Link to="/privacy" className="font-medium text-brand-700 underline dark:text-brand-400">
              سياسة الخصوصية
            </Link>
            .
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
