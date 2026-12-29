'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFormat, usePreferences } from '@/app/providers';
import { BrandMark, Panel } from '@/components/brand';
import { Dialog, confirm } from '@/components/dialogs';
import { ButtonLink, Group, Input } from '@/components/ui';
import { env } from '@/lib/env';
import type { IconName } from '@/components/icon';
import { Disclosure, Setting, SettingsPage } from './ui';

export function HelpSettings() {
  const { t } = useFormat();
  const p = usePreferences();
  const router = useRouter();
  const replay = async () => {
    if (!(await confirm({ icon: 'replay', title: t('تعرض المقدمة تاني؟', 'Replay the tutorial?'), message: t('إعداداتك ومسودتك هيفضلوا محفوظين.', 'Your preferences and draft are kept.'), confirm: t('ابدأ', 'Start') }))) return;
    p.set({ onboarded: false });
    router.push('/onboarding');
  };
  const questions = [
    [t('إزاي أطلب قطعة غيار؟', 'How do I request a part?'), t('من «اطلب قطعة» اختار العربية والقطعة وحدد المنطقة، وبعدين سجّل الدخول عشان تبعت الطلب. العروض بتظهر في «طلباتي».', 'Open Request a part, choose the vehicle and part, and select the area. Sign in to publish. Offers appear in Requests.')],
    [t('فين تفاصيل الحجز والتوصيل؟', 'Where are booking and delivery details?'), t('افتح «حجوزاتي» واختار الحجز. هتلاقي حالة الحجز وتعليمات الاستلام أو التوصيل المتاحة من المحل.', 'Open My bookings and select a booking. It shows the current status and available pickup or delivery details.')],
    [t('فين التنبيهات اللي وصلتني؟', 'Where do I find my alerts?'), t('الإشعارات اللي وصلت لحسابك بتظهر في صندوق الإشعارات هنا. تنبيهات الجهاز نفسها بتشتغل من تطبيق الموبايل.', 'Alerts sent to your account appear in the inbox here. Push alerts on a device come from the mobile app.')],
  ] as const;
  return (
    <SettingsPage title={t('المساعدة والدعم', 'Help & support')}>
      <Panel art="intro-compare-parts" className="relative 2xl:[column-span:all]">
        <div className="relative max-w-md p-6 pe-28 sm:p-9">
          <h2 className="text-[24px] leading-snug lg:text-[30px]">{t('محتاج حد يساعدك؟', 'Need a hand?')}</h2>
          <p className="mt-2 text-[15px] text-on-navy-muted">{t('ابعت سؤالك، والرد بيوصلك هنا في حسابك.', 'Send your question. The reply arrives here in your account.')}</p>
          <ButtonLink href="/interaction/support" variant="navy" icon="support" className="mt-5">{t('كلّم الدعم', 'Contact support')}</ButtonLink>
        </div>
      </Panel>
      <Group title={t('تواصل مع الدعم', 'Contact support')}>
        <Setting id="support-tickets" icon="support" title={t('تذاكر الدعم', 'Support tickets')} subtitle={t('افتح تذكرة أو تابع الردود', 'Open a ticket or follow replies')} href="/interaction/support" />
        <Setting icon="flag" title={t('بلّغ عن مشكلة أو إعلان', 'Report a problem or listing')} href="/interaction/support?topic=report" />
        <Setting icon="highlight" title={t('اقترح ميزة أو ابعت ملاحظة', 'Suggest a feature or send feedback')} href="/interaction/support?topic=feedback" />
      </Group>
      <Group title={t('أسئلة شائعة', 'Frequently asked questions')}>{questions.map(([question, answer]) => <Disclosure key={question} title={question}>{answer}</Disclosure>)}</Group>
      <Group title={t('دليل الموقع', 'Website guide')}><Setting id="replay-intro" icon="replay" title={t('اعرض المقدمة تاني', 'Replay the tutorial')} onClick={() => void replay()} /></Group>
    </SettingsPage>
  );
}

export type Licence = { name: string; version: string; licence: string };
const https = (raw: string) => {
  try { const url = new URL(raw.trim()); return url.protocol === 'https:' && !url.username ? url.toString() : null; } catch { return null; }
};
export function AboutSettings({ licences }: { licences: Licence[] }) {
  const { t, n } = useFormat();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const links: [string | null, IconName, string][] = [[https(env.termsUrl), 'document', t('الشروط والأحكام', 'Terms and conditions')], [https(env.guidelinesUrl), 'community', t('إرشادات المجتمع', 'Community guidelines')], [https(env.socialUrl), 'globe', t('حساب موجود فين الرسمي', 'Official Mawgood Fen social profile')]];
  const found = licences.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <SettingsPage title={t('عن موجود فين', 'About Mawgood Fen')}>
      <Panel art="onboarding-stores" className="relative 2xl:[column-span:all]">
        <div className="relative max-w-md p-6 pe-28 sm:p-9">
          <BrandMark size={64} />
          <h2 className="mt-5 text-[26px] lg:text-[34px]">{t('موجود فين؟', 'Mawgood Fen')}</h2>
          <p className="mt-2 text-[15px] text-on-navy-muted">{t('بتبعت طلب واحد للقطعة اللي محتاجها، والمحلات القريبة تبعتلك أسعارها، وتختار وتحجز.', 'Send one request for the part you need, get prices from nearby stores, then choose and book.')}</p>
        </div>
      </Panel>
      <Group title={t('الإصدار', 'Release')}>
        <Setting id="app-version" icon="info" title={t('إصدار الموقع', 'Website version')} subtitle={n(env.version)} />
        <Disclosure icon="whatsNew" title={t('الجديد في موجود فين', 'What’s new')}>{t('كل اللي في التطبيق بقى متاح من المتصفح: الطلبات والعروض، الحجوزات والرسائل، ولوحة المحل.', 'Everything in the app is now available in your browser: requests and offers, bookings and messages, and the store dashboard.')}</Disclosure>
      </Group>
      <Group title={t('معلومات وروابط', 'Information & links')}>
        <Setting icon="policy" title={t('الخصوصية', 'Privacy policy')} href="/privacy" />
        {links.map(([href, icon, title]) => href && <Setting key={title} icon={icon} title={title} href={href} external />)}
        <Setting id="open-source" icon="code" title={t('تراخيص المصادر المفتوحة', 'Open-source licenses')} subtitle={t(`${n(licences.length)} مكتبة`, `${licences.length} packages`)} onClick={() => setOpen(true)} />
      </Group>
      <Dialog open={open} wide onClose={() => setOpen(false)} icon="code" title={t('تراخيص المصادر المفتوحة', 'Open-source licenses')}>
        <Input type="search" icon="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('دوّر على مكتبة', 'Search packages')} aria-label={t('دوّر على مكتبة', 'Search packages')} />
        <ul dir="ltr" className="my-3 divide-y divide-line text-start text-[14px]">{found.map((item) => <li key={item.name} className="flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 [overflow-wrap:anywhere]">{item.name} <span className="text-muted">{item.version}</span></span><span className="flex-none text-muted">{item.licence}</span></li>)}</ul>
      </Dialog>
    </SettingsPage>
  );
}
