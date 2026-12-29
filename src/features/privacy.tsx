'use client';
import { useFormat } from '@/app/providers';
import { Panel } from '@/components/brand';
import { Page } from '@/components/shell';
import { ButtonLink } from '@/components/ui';

/** What each part is about, then the part itself, both in Arabic and English. */
const paragraphs: [title: [string, string], ar: string, en: string][] = [
  [['الطلبات والمحلات', 'Requests and stores'], 'بنستخدم بيانات الدخول والحساب عشان التطبيق يشتغل معاك. طلباتك وصورك والعروض والحجوزات والرسايل بتساعدك تلاقي القطعة وتشتريها. المحلات المناسبة لطلبك بتشوف تفاصيله والمنطقة اللي بتدور فيها. مشاركة مكانك بالظبط في المحادثة اختيارية.', 'We use your sign-in and account details to run your account. Your requests, photos, offers, bookings and messages help you find and buy parts. Stores that match your request can see its details and your general search area. You choose whether to share your exact location in a chat.'],
  [['اللي بيتحفظ على جهازك', 'What stays on your device'], 'العربيات اللي بتحفظها وسجل البحث ومسودات الطلبات بتتحفظ على جهازك. لو عربيتك مش في القايمة وكتبتها بنفسك، بياناتها بتتبعت لينا عشان نراجعها. البحث في منتجات المحلات بيبعت كلمات البحث والفلاتر للخدمة. لو سيبت رقم الشاسيه في الطلب هيتبعت ضمن الملاحظات وهيظهر للمحلات اللي يوصلها الطلب. تقدر تمسحه قبل الإرسال.', 'Saved cars, search history and local drafts are stored on this device. If your vehicle is not listed and you type it, those details are sent to us for review. Product searches send your query and filters to the service. If a VIN remains in your request, it is sent with the notes and shown to matching stores. Clear it before submitting if you prefer.'],
  [['الورق والمحادثات', 'Papers and chats'], 'ورق التوثيق خاص، وبيشوفه بس المسؤولين اللي عندهم صلاحية. لو حد بلّغ عن محادثة، الدعم يقدر يشوف جزء صغير منها وهو بيراجع البلاغ. بنسجّل مين شافها.', 'Your store papers are private. Only admins with permission can check them. When someone reports a chat, support can read a short part of it to check the report. We keep a record of that access.'],
  [['الخدمات اللي بنستخدمها', 'Services we use'], 'بنستخدم Supabase للحسابات والبيانات، وFirebase لتنبيهات الموبايل لو شغّلتها. لما تفتح الطريق، تطبيق الخرائط هيعرف المكان اللي رايح له. لو استخدمت المساعدة بالصور أو الصوت، هنطلب موافقتك قبل ما نبعت الملف لـ OpenAI.', 'Supabase runs accounts and stores data. Firebase sends phone alerts if you turn them on. When you open directions, the maps app gets the destination. If you use the photo or voice tools, we ask before sending files to OpenAI.'],
  [['جوجل والخريطة والتنبيهات', 'Google, maps and alerts'], 'لو اخترت جوجل، بنستقبل بيانات الحساب اللي بتوافق تشاركها. خدمة Resend ممكن تستقبل عنوان بريدك واسمك لإرسال تنبيهات الدخول. مزوّد الخريطة (OpenStreetMap افتراضيًا) بيستقبل عنوان الإنترنت والأجزاء المعروضة من الخريطة. لو تقارير الأعطال مفعّلة، Sentry بيستقبل معلومات تقنية عن الأعطال والجهاز.', 'When you choose Google, we receive the account details you approve. Resend may receive your email address and name for login alerts. The map tile provider (OpenStreetMap by default) receives your IP address and the map areas viewed. When crash reporting is enabled, Sentry receives technical crash and device information.'],
  [['حذف بياناتك', 'Deleting your data'], 'تقدر تمسح حسابك وبياناته من هنا. ممكن نحتفظ بسجل بعض اللي حصل من غير اسم حسابك، وممكن تفضل نسخ احتياطية لحد ما مدتها تخلص عند مقدم الاستضافة.', 'You can delete your account and its data here. Some activity records may stay after we remove your account identity from them. Backup copies may stay until the hosting provider deletes them on its regular schedule.'],
  [['اختبار أندرويد', 'Android testing'], 'طلب المشاركة في اختبار أندرويد منفصل عن حساب التطبيق. لو عايز تسحب طلبك، راسل الدعم من البريد اللي سجلت بيه ووضّح إنك عايز تسحب طلب الاختبار.', 'Android testing applications are separate from app accounts. To withdraw your application, contact support from the address you used to apply and specify that you want to withdraw from testing.'],
  [['التواصل معانا', 'Getting in touch'], 'للدعم أو طلب حذف حسابك بدون التطبيق، راسلنا من البريد المرتبط بالحساب. لا ترسل كلمة مرور أو رمز تحقق.', 'For support or account deletion without the app, email us from your linked address. Never include a password or sign-in code.'],
];

export function PrivacyScreen() {
  const { t, locale } = useFormat();
  const notice = (page: string) => `https://mawgoodfen.pages.dev/${locale}/${page}/`;
  const link = 'inline-flex min-h-11 items-center font-semibold text-primary hover:underline';
  return (
    <Page title={t('خصوصية موجود فين؟', 'Mawgood Fen privacy')} back quiet>
      <Panel art="intro-nearby-stores" className="relative">
        <div className="relative max-w-lg p-6 pe-24 sm:p-10 lg:py-14">
          <h2 className="text-[27px] leading-tight lg:text-[42px]">{t('استخدام بياناتك', 'How we use your data')}</h2>
          <p className="mt-3 text-[15px] text-on-navy-muted lg:text-[17px]">{t('إيه اللي بنستخدمه، مين يشوفه، وإزاي تمسحه.', 'What we use, who can see it and how to erase it.')}</p>
        </div>
      </Panel>
      <div className="mt-6 divide-y divide-line rounded-card bg-surface px-5 shadow-soft sm:px-8 lg:px-11">
        {paragraphs.map(([title, ar, en]) => <section key={en} className="grid gap-x-10 gap-y-2 py-6 md:grid-cols-[210px_minmax(0,1fr)] lg:py-8"><h3 className="text-[17px] lg:text-[18px]">{t(...title)}</h3><p className="text-[16px] leading-relaxed">{t(ar, en)}</p></section>)}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 py-5">
          <a className={link} href="mailto:mwgodfen@gmail.com" dir="ltr">mwgodfen@gmail.com</a>
          <a className={link} href={notice('privacy')} target="_blank" rel="noreferrer">{t('افتح سياسة الخصوصية', 'Open privacy policy')}</a>
          <a className={link} href={notice('contact')} target="_blank" rel="noreferrer">{t('التواصل والدعم', 'Contact and support')}</a>
          <a className={link} href={notice('delete-account')} target="_blank" rel="noreferrer">{t('طلب الحذف من خارج التطبيق', 'Request deletion without the app')}</a>
        </div>
      </div>
      <ButtonLink href="/account/delete" variant="outline" icon="delete" className="mt-5">{t('حذف الحساب', 'Delete account')}</ButtonLink>
    </Page>
  );
}
