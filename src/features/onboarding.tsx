'use client';
/* eslint-disable @next/next/no-img-element -- fixed local artwork */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useConfig, useFormat, usePreferences, useSession } from '@/app/providers';
import { BrandMark } from '@/components/brand';
import { Icon, type IconName } from '@/components/icon';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { authPath, safeNext } from '@/lib/paths';

type Pair = readonly [string, string];
const slides: { art: string; title: Pair; body: Pair }[] = [
  { art: 'onboarding-parts', title: ['أهلاً بيك في موجود فين', 'Welcome to Mawgood Fen'], body: ['أسهل طريقة تلاقي بيها قطعة غيار عربيتك.', 'Find the spare part your car needs.'] },
  { art: 'onboarding-stores', title: ['المحلات هتوصلك', 'Nearby stores come to you'], body: ['ابعت طلب واحد واستقبل عروض من التجار القريبين منك.', 'Send one request and get offers from merchants near you.'] },
  { art: 'onboarding-offers', title: ['اختار الأنسب ليك', 'Choose what suits you'], body: ['قارن السعر والمسافة والتقييم واحجز أفضل عرض.', 'Compare price, distance and rating, then reserve the best offer.'] },
];
type Point = readonly [IconName, string, string];
const roles: Record<'buyer' | 'seller', { art: string; title: Pair; body: Pair; gets: Point[]; start: Pair; account: Point[] }> = {
  buyer: { art: 'brake-assembly', title: ['مشتري', 'Buyer'], body: ['بدوّر على قطع غيار لعربيتي.', "I'm looking for parts for my car."],
    gets: [['send', 'طلب واحد يوصل لكل المحلات القريبة', 'One request reaches every nearby store'], ['compare', 'قارن العروض بالسعر والمسافة', 'Compare offers by price and distance'], ['chat', 'كلّم المحل واحجز من التطبيق', 'Chat with the store and book in the app']],
    start: ['اعمل حساب عشان تبعت طلبات وتستقبل عروض من المحلات.', 'Create an account to send requests and get offers from stores.'],
    account: [['offer', 'عروض من محلات قريبة', 'Offers from nearby stores'], ['chat', 'رسائل وحجز مباشر', 'Direct chat and booking'], ['box', 'تابع كل طلباتك', 'Track all your requests']] },
  seller: { art: 'intro-nearby-stores', title: ['تاجر', 'Seller'], body: ['عندي محل وببيع قطع غيار.', 'I have a store that sells spare parts.'],
    gets: [['inbox', 'توصلك طلبات من مشترين قريبين', 'Requests from buyers near you'], ['offer', 'ابعت عرضك في ثواني', 'Send your offer in seconds'], ['event', 'نظّم الحجوزات والرسائل في مكان واحد', 'Bookings and chats in one place']],
    start: ['اعمل حساب وسجّل محلك عشان توصلك طلبات العملاء القريبين.', 'Sign up and add your store to get requests from nearby buyers.'],
    account: [['store', 'صفحة خاصة بمحلك', 'A page for your store'], ['inbox', 'طلبات من عملاء قريبين', 'Requests from nearby buyers'], ['insights', 'تابع أداء محلك', 'See how your store is doing']] },
};
type Role = keyof typeof roles;

export function OnboardingScreen() {
  const { t, arabic } = useFormat();
  const router = useRouter();
  const query = useSearchParams();
  const preferences = usePreferences();
  const session = useSession();
  const config = useConfig();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | null>(preferences.role);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const last = slides.length;
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);
  const art = step < last ? slides[step]!.art : roles[role ?? 'buyer'].art;

  const finish = (to?: 'login' | 'register' | 'guest') => {
    const chosen = role ?? 'buyer';
    const wanted = query.get('next');
    const next = wanted ? safeNext(wanted) : chosen === 'seller' ? '/account/merchant' : '/home';
    preferences.set({ role: chosen, onboarded: true });
    router.replace(to === 'login' ? authPath(next) : to === 'register' ? authPath(next, 'register') : to === 'guest' ? '/home' : next);
  };
  const Points = ({ title, items }: { title: string; items: Point[] }) => (
    <div className="enter mt-6">
      <h2 className="text-[13.5px] font-semibold text-on-navy-muted">{title}</h2>
      <ul className="mt-2 space-y-2.5">
        {items.map(([icon, ar, en]) => <li key={en} className="flex items-center gap-3 text-[15.5px]"><Icon name={icon} size={20} className="text-sky" />{t(ar, en)}</li>)}
      </ul>
    </div>
  );
  return (
    <main id="page" tabIndex={-1} className="grid min-h-dvh bg-midnight text-on-navy focus:outline-none lg:grid-cols-2">
      <div className="relative min-h-[34dvh] overflow-hidden lg:order-2 lg:min-h-dvh">
        {[...slides.map((s) => s.art), roles.buyer.art, roles.seller.art].map((name) => (
          <img key={name} src={`/illustrations/${name}.webp`} alt="" className={cn('absolute inset-0 size-full object-cover transition-opacity duration-500', name === art ? 'opacity-100' : 'opacity-0')} />
        ))}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-midnight via-transparent to-transparent lg:bg-gradient-to-r lg:rtl:bg-gradient-to-l" />
      </div>
      <div className="flex flex-col px-5 pb-8 sm:px-10 lg:px-16 lg:py-10">
        <div className="flex items-center gap-3 py-4">
          <BrandMark size={38} /><span className="text-[17px] font-bold">{t('موجود فين؟', 'Mawgood Fen')}</span>
          <button type="button" className="press ms-auto min-h-11 rounded-full px-4 font-semibold hover:bg-white/10" lang={arabic ? 'en' : 'ar'} onClick={() => preferences.set({ locale: arabic ? 'en' : 'ar', systemLocale: false })}>{arabic ? 'English' : 'العربية'}</button>
          {step < last && <button type="button" className="press min-h-11 rounded-full px-4 text-on-navy-muted hover:bg-white/10" onClick={() => setStep(last)}>{t('عدّي المقدمة', 'Skip')}</button>}
        </div>
        <div className="my-auto w-full max-w-xl py-6">
          {step < last ? (
            <div key={step} className="enter">
              <h1 ref={heading} tabIndex={-1} className="text-[32px] focus:outline-none lg:text-[48px]">{t(...slides[step]!.title)}</h1>
              <p className="mt-3 text-[17px] text-on-navy-muted lg:text-[19px]">{t(...slides[step]!.body)}</p>
            </div>
          ) : step === last ? (
            <div className="enter">
              <h1 ref={heading} tabIndex={-1} className="text-[30px] focus:outline-none lg:text-[40px]">{t('إنت مين؟', 'Who are you?')}</h1>
              <p className="mt-2 text-[16px] text-on-navy-muted">{t('اختار عشان نجهزلك التطبيق. تقدر تغيّر ده بعدين من حسابك.', 'Choose so we can set up the app for you. You can change this later from your account.')}</p>
              <div role="radiogroup" aria-label={t('إنت مين؟', 'Who are you?')} className="mt-6 grid gap-3 sm:grid-cols-2">
                {(Object.keys(roles) as Role[]).map((key) => (
                  <button key={key} type="button" role="radio" aria-checked={role === key} onClick={() => setRole(key)} className={cn('relative overflow-hidden rounded-card border-2 text-start press [--press:.985]', role === key ? 'border-glow bg-white/12' : 'border-white/12 bg-white/5 hover:bg-white/10')}>
                    <img src={`/illustrations/${roles[key].art}.webp`} alt="" className="h-28 w-full object-cover" />
                    <span className="block p-4"><span className="flex items-center justify-between text-[19px] font-bold">{t(...roles[key].title)}<Icon name={role === key ? 'checkCircleFill' : 'radioOff'} className={role === key ? 'text-sky' : 'text-on-navy-muted'} /></span><span className="mt-1 block text-[14.5px] text-on-navy-muted">{t(...roles[key].body)}</span></span>
                  </button>
                ))}
              </div>
              {role && <Points key={role} title={t('هتاخد إيه', 'What you get')} items={roles[role].gets} />}
            </div>
          ) : (
            <div className="enter">
              <h1 ref={heading} tabIndex={-1} className="text-[30px] focus:outline-none lg:text-[40px]">{t('يلا نبدأ', "Let's get you started")}</h1>
              <p className="mt-2 text-[16px] text-on-navy-muted">{t(...roles[role ?? 'buyer'].start)}</p>
              <Points title={t('مع حسابك', 'With your account')} items={roles[role ?? 'buyer'].account} />
            </div>
          )}
        </div>
        <div className="w-full max-w-xl space-y-3">
          <div aria-hidden className="flex gap-2 pb-2">{Array.from({ length: last + 2 }, (_, i) => <span key={i} className={cn('h-1.5 rounded-full transition-all', i === step ? 'w-7 bg-white' : 'w-1.5 bg-white/30')} />)}</div>
          {step <= last ? (
            <div className="flex gap-3">
              {step > 0 && <Button size="lg" variant="ghost" className="text-on-navy hover:bg-white/10" onClick={() => setStep(step - 1)}>{t('ارجع', 'Back')}</Button>}
              <Button size="lg" block disabled={step === last && !role} onClick={() => (step === last && session.active ? finish() : setStep(step + 1))}>{step === last - 1 ? t('ابدأ دلوقتي', 'Get started') : t('كمّل', 'Continue')}</Button>
            </div>
          ) : (
            <>
              {config.registration && <Button size="lg" block onClick={() => finish('register')}>{t('اعمل حساب', 'Create account')}</Button>}
              <Button size="lg" block variant={config.registration ? 'outline' : 'primary'} className={config.registration ? 'border-white/25 bg-transparent text-on-navy hover:bg-white/10' : undefined} onClick={() => finish('login')}>{t('عندي حساب، سجّل دخولي', 'I have an account, sign in')}</Button>
              <div className="flex items-center justify-between">
                <Button variant="ghost" className="text-on-navy-muted hover:bg-white/10" onClick={() => setStep(last)}>{t('ارجع', 'Back')}</Button>
                <Button variant="ghost" className="text-on-navy hover:bg-white/10" onClick={() => finish('guest')}>{t('كمّل كضيف', 'Continue as guest')}</Button>
              </div>
              <p className="text-center text-[13.5px] text-on-navy-muted">{t('كضيف تقدر تتفرج على التطبيق، لكن لازم تسجّل دخولك عشان تبعت طلب.', 'As a guest you can look around, but you need to sign in to send a request.')}</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
