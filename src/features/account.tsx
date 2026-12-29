'use client';
/* eslint-disable @next/next/no-img-element -- private or generated pictures */
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { profileKey, useFormat, usePreferences, useProfile, useSession } from '@/app/providers';
import { useSignOut } from '@/components/account-menu';
import { Avatar, Panel } from '@/components/brand';
import { Dialog, ask, confirm } from '@/components/dialogs';
import { CodeInput } from '@/components/code-input';
import { PhoneInput } from '@/components/fields';
import { Icon, type IconName } from '@/components/icon';
import Link from '@/components/link';
import { Menu } from '@/components/menu';
import { Page, Protected, stages } from '@/components/shell';
import { Side, Stage } from '@/components/stage';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Choices, Failure, Field, Group, Input, Loading, Notice, Query, RowLink, Toggle } from '@/components/ui';
import { cn } from '@/lib/cn';
import * as account from '@/lib/account';
import { env } from '@/lib/env';
import { errorText } from '@/lib/errors';
import { normalizedPhone, validPhone } from '@/lib/format';
import { preparePhoto } from '@/lib/images';
import { safeNext } from '@/lib/paths';
import { characters, emailCodeLength, isEmail, minimumPassword } from '@/lib/validate';
import { refreshedKey } from './settings/display';
import { Remove, Setting, SettingsPage, Switch } from './settings/ui';

/** Runs one account change at a time and reports how it went. */
function useRun() {
  const f = useFormat();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      if (success) toast(success, { tone: 'success' });
      return true;
    } catch (error) {
      toast(errorText(f, error), { tone: 'danger' });
      return false;
    } finally { setBusy(false); }
  };
  return { busy, run };
}
function useLeave() {
  const { t } = useFormat();
  const router = useRouter();
  const session = useSession();
  const signOut = useSignOut();
  return {
    signOut,
    signOutEverywhere: async () => {
      const ok = await confirm({ icon: 'devices', danger: true, title: t('تخرج من كل الأجهزة؟', 'Sign out on all devices?'), message: t('هتحتاج تسجّل دخولك تاني على كل جهاز، ومنهم الجهاز ده.', 'You will need to sign in again on every device, including this one.'), confirm: t('اخرج من الكل', 'Sign out everywhere'), run: account.signOutEverywhere });
      if (ok) router.push('/profile');
    },
    /** Resolves to true once the account is gone. */
    remove: () => {
      const user = session.active?.id;
      return confirm({
        icon: 'delete', danger: true, title: t('حذف الحساب؟', 'Delete your account?'), confirm: t('احذف حسابي', 'Delete my account'),
        message: t('هنحذف حسابك نهائي ونمسح الملفات المرتبطة بيه. ممكن تفضل سجلات من غير اسمك ونسخ احتياطية لحد انتهاء مدتها.', 'Your account and associated files will be permanently deleted. De-identified activity and backups may remain as described in Privacy.'),
        run: async () => {
          if (!user) return;
          await account.deleteAccount(user);
          forgetAccount(user);
        },
      });
    },
  };
}
/** Clears what this device kept for a deleted account. */
function forgetAccount(user: string) {
  try {
    for (const key of Object.keys(localStorage))
      if ([`fen.discovery.${user}`, `market.vehicle.${user}`, refreshedKey(user)].includes(key) || key.startsWith(`market.request.${user}.`)) localStorage.removeItem(key);
  } catch { /* The deletion itself is complete; storage can be switched off. */ }
}

// Profile -------------------------------------------------------------------------------------
export function AccountScreen() {
  const { t } = useFormat();
  const { ready, active, user } = useSession();
  return (
    <Page title={t('حسابي', 'Profile')} quiet={Boolean(active)}>
      {!ready || (user && !active) ? <Loading /> : active ? <SignedIn user={active} /> : <Guest />}
    </Page>
  );
}
function Guest() {
  const { t } = useFormat();
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
      <Stage beside art="onboarding-offers" points={stages.box!(t)[1]} title={t('بتتصفح كضيف', 'Browsing as a guest')} text={t('سجّل عشان تطلب قطع، تحجز، وتكلّم المحلات.', 'Sign in to request parts, reserve and message stores.')}
        actions={<ButtonLink href="/account/auth?next=/profile" size="lg" icon="login">{t('سجّل دخولك أو اعمل حساب', 'Sign in or create an account')}</ButtonLink>} />
      <Group title={t('الإعدادات', 'Settings')}>
        <RowLink icon="settings" title={t('كل الإعدادات', 'All settings')} subtitle={t('المظهر، الخصوصية، التنبيهات والمزيد', 'Appearance, privacy, notifications and more')} href="/settings" />
        <RowLink icon="car" title={t('عربياتي', 'My cars')} href="/settings/cars" />
        <RowLink icon="help" title={t('المساعدة والدعم', 'Help & support')} href="/settings/help" />
      </Group>
    </div>
  );
}
function SignedIn({ user }: { user: account.Identity }) {
  const { t } = useFormat();
  const { role } = usePreferences();
  const profile = useProfile();
  const queries = useQueryClient();
  const router = useRouter();
  const leave = useLeave();
  const remove = async () => {
    if (await leave.remove()) { toast(t('حسابك اتحذف.', 'Your account was deleted.')); router.push('/home'); } else void queries.invalidateQueries({ queryKey: profileKey(user.id) });
  };
  const shortcuts: [IconName, string, string][] = [['box', t('طلباتي', 'Requests'), '/requests'], ['event', t('حجوزاتي', 'Bookings'), '/interaction/reservations'], ['car', t('عربياتي', 'My cars'), '/settings/cars'], ['radar', t('الرادار', 'Radar'), '/market/radar']];
  const exit = (
    <Group>
      <RowLink icon="logout" title={t('تسجيل الخروج', 'Sign out')} onClick={() => void leave.signOut()} />
      <RowLink icon="delete" danger title={t('حذف الحساب', 'Delete account')} onClick={() => void remove()} />
    </Group>
  );
  return (
    <Query query={profile}>{(p) => (
      <div className="space-y-6 lg:space-y-8">
        <Panel art="brake-assembly" className="relative">
          <div className="relative flex items-start gap-x-5 p-5 sm:p-8 lg:items-center lg:gap-x-8 lg:px-11 lg:py-11">
            <span className="pop rounded-full ring-2 ring-white/20 lg:hidden"><Avatar name={p.name} url={p.avatarUrl} size={72} /></span>
            <span className="pop hidden rounded-full ring-2 ring-white/20 lg:block"><Avatar name={p.name} url={p.avatarUrl} size={116} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[24px] leading-tight lg:text-[38px]">{p.name ?? t('حسابك جديد', 'New account')}</h2>
              <p className="mt-1 text-[14px] text-on-navy-muted [overflow-wrap:anywhere] lg:text-[15.5px]"><bdi>{[user.email, user.phone].filter(Boolean).join(' · ')}</bdi></p>
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] font-medium">
                <span className="inline-flex items-center gap-2"><Icon name={role === 'seller' ? 'store' : 'bag'} size={17} className="text-sky" />{role === 'seller' ? t('بايع', 'Seller') : t('مشتري', 'Buyer')}</span>
                {p.stores.length > 0 && <span className="inline-flex items-center gap-2"><Icon name="verifiedFill" size={17} className="text-mint" />{t('صاحب محل موثّق', 'Verified store owner')}</span>}
              </p>
              <ButtonLink href="/account/profile" variant="navy" icon="edit" size="sm" className="mt-5">{t('عدّل حسابك', 'Edit your account')}</ButtonLink>
            </div>
          </div>
          {p.name && !p.deleting && (
            <nav aria-label={t('اختصاراتك', 'Quick access')} className="relative grid grid-cols-4 border-t border-white/10 bg-[#0a0d18]/80 backdrop-blur-md">{shortcuts.map(([icon, label, href]) => (
              <Link key={href} href={href} className="flex flex-col items-center gap-1.5 border-white/10 px-1 py-4 text-[13px] font-medium transition-colors hover:bg-white/8 sm:flex-row sm:justify-center sm:gap-3 sm:text-[14.5px] lg:py-5 [&+&]:border-s"><Icon name={icon} size={20} className="text-sky" />{label}</Link>
            ))}</nav>
          )}
        </Panel>
        <div className="space-y-6 lg:space-y-7">
        {p.deleting ? (
          <><Notice tone="warning">{t('الحذف بدأ. لو العملية ما اكتملتش، اختار حذف الحساب تاني.', 'Account deletion started. If it did not complete, choose Delete account to retry.')}</Notice>{exit}</>
        ) : (
          <>
            {!p.name && <Stage beside art="onboarding-offers" points={stages.box!(t)[1]} title={t('باقي خطوة واحدة', 'One step left')} text={t('كمّل ملفك عشان تقدر تطلب وتتواصل مع المحلات.', 'Add your details to ask for parts and message stores.')} actions={<ButtonLink href="/account/profile" size="lg" icon="badge">{t('كمّل بياناتك', 'Add your details')}</ButtonLink>} />}
            <div className={cn('grid items-start gap-6', p.name && 'md:grid-cols-2 xl:grid-cols-3')}>
              <div className="space-y-6">
                {p.name && <Group title={t('التسوّق', 'Shopping')}><RowLink icon="store" title={t('قطع جاهزة في المحلات', 'Parts ready in stores')} subtitle={t('سعر ومكان ورقم المحل', 'Price, location and the store number')} href="/market/products" /></Group>}
                <Group title={t('الإعدادات', 'Settings')}>
                  {p.name && <RowLink icon="settingsPerson" title={t('بيانات الحساب والأمان', 'Account details and security')} subtitle={t('الاسم، الإيميل، الموبايل، كلمة السر', 'Name, email, mobile, password')} href="/account/profile" />}
                  <RowLink icon="settings" title={t('كل الإعدادات', 'All settings')} subtitle={t('المظهر، الخصوصية، التنبيهات والمزيد', 'Appearance, privacy, notifications and more')} href="/settings" />
                  {p.name && <RowLink icon="notification" title={t('التنبيهات', 'Notifications')} href="/interaction/notification-preferences" />}
                </Group>
              </div>
              <div className="space-y-6">
                {p.name && (
                  <>
                    <Group title={t('محلّك', 'Your store')}>
                      {p.stores.map((s) => <RowLink key={s.id} icon="compare" title={t(`ادخل كتاجر · ${s.name}`, `Sell as ${s.name}`)} href={`/market/store/${s.id}`} />)}
                      {p.stores.map((s) => <RowLink key={s.id} icon="box" title={t(`منتجات ${s.name}`, `${s.name} products`)} href={`/market/store/${s.id}/products`} />)}
                      <RowLink icon="store" title={t('سجّل محلّك ووثّقه', 'Register or verify your store')} href="/account/merchant" />
                    </Group>
                    <Group title={t('المساعدة', 'Help')}><RowLink icon="support" title={t('كلّم الدعم', 'Contact support')} subtitle={t('ردّنا بيوصلك هنا في حسابك', 'We reply right here in your account')} href="/interaction/support" /></Group>
                  </>
                )}
              </div>
              <div className="xl:pt-[29px]">{exit}</div>
            </div>
          </>
        )}
        </div>
      </div>
    )}</Query>
  );
}

// Account details -----------------------------------------------------------------------------
export function ProfileScreen() {
  const { t } = useFormat();
  const { active } = useSession();
  const profile = useProfile();
  const p = profile.data;
  if (active && p?.name && !p.deleting && !account.needsGoogleDetails(active, p)) return <Details user={active} profile={p} />;
  return (
    <Page title={p?.name ? t('إعدادات الحساب', 'Account settings') : t('بيانات حسابك', 'Your details')} back="/profile" width="form">
      <Protected icon="person" message={t('سجّل دخولك عشان تدير حسابك.', 'Sign in to manage your account.')}>
        <Query query={profile}>{(data) => data.deleting ? <Notice tone="warning">{t('بنحذف الحساب.', 'We are deleting your account.')}</Notice> : active && <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"><ProfileForm user={active} profile={data} /><Side art="onboarding-parts" title={t('باقي خطوة واحدة', 'One step left')} points={stages.box!(t)[1]} /></div>}</Query>
      </Protected>
    </Page>
  );
}

function ProfileForm({ user, profile }: { user: account.Identity; profile: account.Profile }) {
  const f = useFormat();
  const { t } = f;
  const preferences = usePreferences();
  const queries = useQueryClient();
  const session = useSession();
  const router = useRouter();
  const resume = useSearchParams().get('continue');
  const firstTime = !profile.name;
  const mobileNeeded = account.needsGoogleDetails(user, profile);
  const google = user.providers.includes('google');
  const askRole = useRef(firstTime && !preferences.role).current;
  const [usePhoto, setUsePhoto] = useState(true);
  const [notice, setNotice] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [role, setRole] = useState<'buyer' | 'seller' | null>(null);
  const schema = z.object({
    name: z.string().trim().refine((v) => characters(v) >= 2, t('اكتب حرفين أو أكتر في اسمك.', 'Use at least 2 letters for your name.')),
    mobile: z.string().refine((v) => !mobileNeeded || validPhone(normalizedPhone(v)), t('اكتب رقم موبايل صحيح.', 'Enter a valid mobile number.')),
    consent: z.boolean().refine((v) => !firstTime || v, t('وافق على الشروط والخصوصية علشان تكمّل.', 'Accept the terms and privacy notice to continue.')),
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: profile.name ?? user.suggestedName ?? '', mobile: user.contactMobile ?? '', consent: false } });
  const { errors, isSubmitting: busy } = form.formState;
  const save = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await account.saveProfile(values.name.trim(), mobileNeeded ? normalizedPhone(values.mobile) : undefined);
      if (role) preferences.set({ role });
      if (firstTime && usePhoto && user.providerPhoto && !profile.avatarUrl) {
        // A missing or unreadable photo never blocks the profile.
        try {
          const photo = await account.providerPhoto(user.providerPhoto);
          if (photo) await account.uploadAvatar(await preparePhoto(photo, { edge: 512, square: true }));
        } catch { /* It can still be added from account settings. */ }
      }
      await session.refresh();
      await queries.invalidateQueries({ queryKey: profileKey(user.id) });
      toast(t('اتحفظت بياناتك.', 'Your details were saved.'), { tone: 'success' });
      router.replace(resume ? safeNext(resume) : '/profile');
    } catch (error) { setFailure(error); }
  });
  return (
    <form noValidate onSubmit={(e) => void save(e)}>
      <Card className="space-y-5 lg:p-7">
        {firstTime && google && (
          <div className="flex items-center gap-3 rounded-control bg-sunken p-3">
            <Avatar name={user.suggestedName} url={user.providerPhoto} size={48} />
            <div className="min-w-0 flex-1"><p className="font-semibold">{t('اتوصلت بحساب جوجل', 'Connected with Google')}</p><p className="truncate text-[13.5px] text-muted" dir="ltr">{user.email}</p></div>
            <Icon name="verifiedFill" size={20} className="text-success" />
          </div>
        )}
        <Field label={t('الاسم اللي هيظهر', 'Display name')} error={errors.name?.message}><Input large icon="badge" maxLength={80} autoComplete="name" disabled={busy} {...form.register('name')} /></Field>
        {mobileNeeded && <Field label={t('رقم الموبايل', 'Mobile number')} error={errors.mobile?.message}><Controller control={form.control} name="mobile" render={({ field }) => <PhoneInput {...field} disabled={busy} />} /></Field>}
        {firstTime && user.providerPhoto && <Toggle icon="accountCircle" label={t('استخدم صورة جوجل بتاعتي', 'Use my Google photo')} hint={t('تقدر تغيّرها بعدين من الإعدادات.', 'You can change it later in settings.')} checked={usePhoto} disabled={busy} onChange={setUsePhoto} />}
        {askRole && <div><p className="mb-2 text-[13.5px] font-semibold">{t('هتستخدم الموقع إزاي؟', 'How will you use the website?')}</p><Choices label={t('هتستخدم الموقع إزاي؟', 'How will you use the website?')} value={role} onChange={setRole} disabled={busy} options={[['buyer', t('بشتري قطع', 'I buy parts'), 'bag'], ['seller', t('عندي محل', 'I have a store'), 'store']]} /></div>}
        {firstTime && (
          <div className="space-y-3">
            <Button variant="outline" size="sm" icon="document" aria-expanded={notice} onClick={() => setNotice(!notice)}>{notice ? t('اقفل الشروط والخصوصية', 'Hide terms and privacy notice') : t('اقرأ الشروط والخصوصية', 'Read terms and privacy notice')}</Button>
            {notice && (
              <div className="space-y-3 rounded-control bg-sunken p-4 text-[14px]">
                <p>{t('استخدم حسابك الشخصي فقط وقدّم بيانات صحيحة. بنستخدم إيميلك أو رقمك لتسجيل الدخول، واسمك لملفك. بيانات المحل ومستنداته بتستخدم لمراجعة طلب التسجيل. تقدر تطلب حذف الحساب من الإعدادات.', 'Use your own account and provide accurate information. We use your email or phone to sign you in and your name for your profile. Business details and documents are used to review merchant registration. You can request account deletion from settings.')}</p>
                <p>{t('ممنوع الإساءة أو التحرش أو عرض سلع ممنوعة أو مقلّدة أو نشر بيانات حد من غير موافقته. بلّغ عن المخالفات من المحادثة أو الدعم، وتقدر تحظر التواصل من قائمة المحادثة. الإدارة بتراجع البلاغات وقد تحذف المحتوى أو توقّف الحساب.', 'Abuse, harassment, illegal or counterfeit goods and sharing anyone’s personal data without consent are prohibited. Report violations in chat or through Support. You can block contact from the chat menu. Moderators review reports and may remove content or suspend accounts.')}</p>
                <a href="/privacy" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">{t('تفاصيل الخصوصية', 'Privacy details')}</a>
              </div>
            )}
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-medium"><input type="checkbox" disabled={busy} aria-invalid={Boolean(errors.consent) || undefined} aria-describedby={errors.consent ? 'consent-note' : undefined} className="size-5 accent-[var(--accent-fill)]" {...form.register('consent')} />{t('أوافق على الشروط وإشعار الخصوصية', 'I accept the terms and privacy notice')}</label>
            {errors.consent && <p id="consent-note" role="alert" className="text-[13px] font-medium text-error">{errors.consent.message}</p>}
          </div>
        )}
        {failure != null && <Notice tone="danger">{errorText(f, failure)}</Notice>}
        <Button type="submit" size="lg" block busy={busy}>{t('احفظ بياناتك', 'Save profile')}</Button>
        {mobileNeeded && <Button variant="ghost" block disabled={busy} onClick={() => void account.signOut().then(() => router.push('/account/auth'), setFailure)}>{t('اخرج من الحساب', 'Sign out')}</Button>}
      </Card>
    </form>
  );
}

function useCodeCheck(length = emailCodeLength) {
  const { t, n } = useFormat();
  return (value: string) => (/^\d+$/.test(value) && value.length === length ? undefined : t(n(`اكتب الكود اللي من ${length} أرقام.`), `Enter the ${length}-digit code.`));
}
function Details({ user, profile }: { user: account.Identity; profile: account.Profile }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const session = useSession();
  const router = useRouter();
  const leave = useLeave();
  const code = useCodeCheck();
  const { busy, run } = useRun();
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const reload = () => queries.invalidateQueries({ queryKey: profileKey(user.id) });
  const done = [Boolean(profile.name?.trim()), user.emailVerified || user.phoneVerified, profile.avatarUrl !== null].filter(Boolean).length;
  const percent = Math.round((done / 3) * 100);
  const go = t('كمّل', 'Continue');

  const photo = (file: File | undefined) => file && void run(async () => { await account.uploadAvatar(await preparePhoto(file, { edge: 512, square: true })); await reload(); }, t('صورتك اتغيّرت.', 'Photo updated.'));
  const editName = async () => {
    const saved = await ask({ icon: 'badge', title: t('الاسم اللي هيظهر', 'Display name'), confirm: t('احفظ', 'Save'), input: { kind: 'text', max: 80, value: profile.name ?? '', label: t('الاسم', 'Name'), check: (v) => (characters(v) >= 2 ? undefined : t('اكتب حرفين أو أكتر في اسمك.', 'Use at least 2 letters for your name.')) }, run: async (name) => { await account.saveProfile(name); await reload(); } });
    if (saved !== null) toast(t('اتحفظ الاسم.', 'Name saved.'), { tone: 'success' });
  };
  const editContact = async () => {
    const saved = await ask({ icon: 'phone', title: t('موبايل التواصل', 'Contact number'), confirm: t('احفظ', 'Save'), input: { kind: 'tel', max: 24, value: user.contactMobile ?? '', label: t('رقم الموبايل بكود الدولة', 'Mobile number with country code'), check: (v) => (validPhone(normalizedPhone(v)) ? undefined : t('اكتب رقم صحيح بكود الدولة.', 'Enter a valid international number.')) }, run: async (mobile) => { await account.saveProfile(profile.name!, normalizedPhone(mobile)); await session.refresh(); } });
    if (saved !== null) toast(t('اتحفظ رقم التواصل.', 'Contact number saved.'), { tone: 'success' });
  };
  const changed = () => { toast(t('الإيميل اتغيّر.', 'Email changed.'), { tone: 'success' }); void session.refresh(); };
  const pending = () => toast(t('تغيير الإيميل لسه مستني التأكيد.', 'Email change is awaiting confirmation.'), { tone: 'info' });
  const editEmail = async () => {
    const email = await ask({ icon: 'atSign', title: t('غيّر الإيميل', 'Change email'), confirm: go, input: { kind: 'email', label: t('الإيميل الجديد', 'New email address'), check: (v) => (isEmail(v) ? undefined : t('اكتب إيميل بالشكل ده name@example.com.', 'Enter an email like name@example.com.')) }, run: account.changeEmail });
    if (email === null) return;
    let complete = false;
    const first = await ask({ icon: 'pin', title: t('أكّد إيميلك الجديد', 'Confirm your new email'), message: t(n(`بعتنا كود من 8 أرقام على `) + email, `We sent an 8-digit code to ${email}.`), confirm: go, input: { kind: 'code', label: t('كود الإيميل', 'Email code'), check: code }, run: async (token) => { complete = await account.confirmEmailChange(email, token); } });
    if (first === null) return pending();
    if (complete) return changed();
    if (!user.email) return pending();
    const second = await ask({ icon: 'pin', title: t('أكّد الإيميل الحالي كمان', 'Confirm your current email too'), message: t(`اكتب الكود اللي وصل على ${user.email} عشان التغيير يكتمل.`, `Enter the code sent to ${user.email} to finish the change.`), confirm: go, input: { kind: 'code', label: t('كود الإيميل الحالي', 'Current email code'), check: code }, run: async (token) => { complete = await account.confirmEmailChange(user.email!, token); } });
    if (second !== null && complete) changed(); else pending();
  };
  const remove = async () => { if (await leave.remove()) { toast(t('حسابك اتحذف.', 'Your account was deleted.')); router.push('/home'); } else void reload(); };
  const state = (value: string | null, verified: boolean) => (value ? <><bdi>{value}</bdi>{'\n'}{verified ? t('مؤكد', 'Verified') : t('غير مؤكد', 'Unverified')}</> : t('مش مضاف', 'Not added'));
  const providers: Record<string, string> = { google: 'Google', apple: 'Apple', email: t('الإيميل', 'Email'), phone: t('رقم الموبايل', 'Phone') };
  return (
    <SettingsPage title={t('إعدادات الحساب', 'Account settings')}>
      <Card className="space-y-4">
        <div className="flex items-center gap-4"><Avatar name={profile.name} url={profile.avatarUrl} size={64} /><div className="min-w-0"><h2 className="truncate text-[19px]">{profile.name}</h2><p className="text-[14px] text-muted">{t('بياناتك الشخصية', 'Personal account details')}</p></div></div>
        <div>
          <p className="mb-1.5 flex justify-between text-[14px] font-semibold"><span id="completion">{t('اكتمال الملف الشخصي', 'Profile completion')}</span><span>{n(percent)}%</span></p>
          <div role="progressbar" aria-labelledby="completion" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent-fill transition-[width]" style={{ width: `${percent}%` }} /></div>
          {percent < 100 && <p className="mt-2 text-[13.5px] text-muted">{t('بيكتمل ملفك بالاسم، وسيلة تواصل مؤكدة، وصورة.', 'Complete your profile with a name, verified contact, and photo.')}</p>}
        </div>
      </Card>
      <input ref={picker} type="file" accept="image/png,image/jpeg" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { photo(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { photo(e.target.files?.[0]); e.target.value = ''; }} />
      <Group title={t('بياناتك', 'Your details')}>
        <Setting id="profile-photo" icon="camera" title={t('صورة الحساب', 'Profile photo')} subtitle={busy ? t('بنحفظ…', 'Saving…') : undefined} trailing={
          <Menu icon="edit" label={t('غيّر صورة الحساب', 'Change profile photo')} disabled={busy} items={[
            { icon: 'imageSearch', label: t('اختار من صورك', 'Choose a photo'), onSelect: () => picker.current?.click() },
            { icon: 'camera', label: t('صوّر دلوقتي', 'Take a photo'), onSelect: () => camera.current?.click() },
            profile.avatarUrl !== null && { icon: 'delete', danger: true, label: t('شيل الصورة', 'Remove photo'), onSelect: () => void run(async () => { await account.removeAvatar(); await reload(); }, t('اتشالت الصورة.', 'Photo removed.')) },
          ]} />} />
        <Setting id="profile-name" icon="badge" title={t('الاسم', 'Name')} subtitle={profile.name} disabled={busy} onClick={() => void editName()} />
        <Setting id="profile-email" icon="atSign" title={t('الإيميل', 'Email')} subtitle={state(user.email, user.emailVerified)} disabled={busy} onClick={() => void editEmail()} />
        <Setting id="profile-phone" icon="phone" title={t('رقم التواصل', 'Contact number')} subtitle={user.contactMobile ? <bdi>{user.contactMobile}</bdi> : t('مش مضاف', 'Not added')} disabled={busy} onClick={() => void editContact()} />
        {user.phone && <Setting icon="phone" title={t('رقم تسجيل الدخول', 'Sign-in number')} subtitle={state(user.phone, user.phoneVerified)} />}
      </Group>
      <Group title={t('الحساب', 'Account')}>
        <Setting id="connected-accounts" icon="devices" title={t('الحسابات المرتبطة', 'Connected accounts')} subtitle={user.providers.map((p) => providers[p] ?? p).join(' · ') || t('مفيش طرق دخول إضافية', 'No additional sign-in methods')} />
        {env.identityLinking && !user.providers.includes('google') && <Setting icon="personAdd" title={t('اربط حساب Google', 'Link Google account')} disabled={busy} onClick={() => void run(account.linkGoogle)} />}
        <Setting icon="event" title={t('تاريخ إنشاء الحساب', 'Account created')} subtitle={f.date(new Date(user.createdAt), true)} />
        <Setting icon="shield" title={t('مركز الأمان', 'Security Center')} href="/settings/security" />
        <Setting icon="lock" title={t('مركز الخصوصية', 'Privacy Center')} href="/settings/privacy" />
        <Setting icon="logout" title={t('تسجيل الخروج', 'Sign out')} disabled={busy} onClick={() => void leave.signOut()} />
        <Setting icon="delete" danger title={t('حذف الحساب', 'Delete account')} disabled={busy} onClick={() => void remove()} />
      </Group>
    </SettingsPage>
  );
}

// Security and privacy ------------------------------------------------------------------------
export function SecuritySettings() {
  const { t } = useFormat();
  const { ready, active } = useSession();
  const profile = useProfile();
  return (
    <SettingsPage title={t('مركز الأمان', 'Security Center')}>
      {!ready ? <Loading /> : !active ? <Group title={t('أمان الحساب', 'Account security')}><Setting icon="shield" title={t('سجّل دخولك', 'Sign in')} subtitle={t('عشان تدير كلمة السر والتحقق بخطوتين.', 'Manage your password and two-step verification.')} href="/account/auth?next=/settings/security" /></Group>
        : <Query query={profile}>{(p) => (p.deleting ? <Notice tone="warning">{t('بنحذف الحساب.', 'Account deletion is in progress.')}</Notice> : <Security user={active} />)}</Query>}
    </SettingsPage>
  );
}
function Security({ user }: { user: account.Identity }) {
  const f = useFormat();
  const { t, n } = f;
  const code = useCodeCheck();
  const leave = useLeave();
  const { busy, run } = useRun();
  const factors = useQuery({ queryKey: ['factors', user.id], queryFn: account.secondFactors });
  const keys = useQuery({ queryKey: ['passkeys', user.id], queryFn: account.passkeys, enabled: env.passkeys });
  const [setup, setSetup] = useState<Awaited<ReturnType<typeof account.startAuthenticator>> | null>(null);
  const verified = factors.data?.filter((factor) => factor.status === 'verified');
  const on = Boolean(verified?.length);

  const password = async () => {
    let needsCode = false;
    const next = await ask({
      icon: 'lock', title: t('غيّر كلمة السر', 'Change password'), confirm: t('كمّل', 'Continue'),
      input: { kind: 'password', label: t('كلمة السر الجديدة', 'New password'), check: (v) => (v.length >= minimumPassword ? undefined : t(n('اكتب 10 حروف أو أرقام على الأقل.'), 'Use at least 10 characters.')) },
      run: async (value) => {
        try { await account.changePassword(value); } catch (error) {
          if ((error as { code?: string }).code !== 'REAUTH_REQUIRED') throw error;
          await account.requestReauthentication();
          needsCode = true;
        }
      },
    });
    if (next === null) return;
    if (needsCode && (await ask({ icon: 'pin', title: t('أكد إنه إنت', 'Make sure it is you'), message: t('بعتنا كود على إيميلك عشان نأكد التغيير.', 'We emailed you a code to confirm this change.'), confirm: t('كمّل', 'Continue'), input: { kind: 'code', label: t('كود الإيميل', 'Email code'), check: code }, run: (token) => account.changePassword(next, token) })) === null) return;
    toast(t('اتغيّرت كلمة السر.', 'Password changed.'), { tone: 'success' });
  };
  const twoStep = async (enable: boolean) => {
    if (enable) return void run(async () => setSetup(await account.startAuthenticator()));
    const off = await confirm({ icon: 'warningShield', danger: true, title: t('تقفل التحقق بخطوتين؟', 'Turn off two-step verification?'), message: t('هتدخل بكلمة السر أو كود البريد بس.', 'You will sign in with only your password or email code.'), confirm: t('اقفله', 'Turn off'), run: async () => { for (const factor of verified ?? []) await account.removeFactor(factor.id); } });
    void factors.refetch();
    if (off) toast(t('اتقفل التحقق بخطوتين.', 'Two-step verification is off.'), { tone: 'success' });
  };
  const recover = async (email: string) => {
    if (await confirm({ icon: 'mail', title: t('إعادة تعيين كلمة السر؟', 'Reset your password?'), message: t('هنبعت رابط إعادة التعيين على إيميل حسابك.', 'We will send a reset link to your account email.'), confirm: t('ابعت الرابط', 'Send link'), run: () => account.sendPasswordReset(email) })) toast(t('راجع إيميلك.', 'Check your email.'), { tone: 'success' });
  };
  const removeKey = async (key: string) => {
    if (await confirm({ icon: 'keyOff', danger: true, title: t('تشيل مفتاح المرور ده؟', 'Remove this passkey?'), message: t('مش هتقدر تدخل بيه تاني.', 'You will no longer be able to sign in with it.'), confirm: t('شيله', 'Remove'), run: () => account.removePasskey(key) })) { void keys.refetch(); toast(t('اتشال مفتاح المرور.', 'Passkey removed.'), { tone: 'success' }); }
  };
  const last = user.lastSignInAt ? new Date(user.lastSignInAt) : null;
  return (
    <>
      {verified && (on ? <Notice tone="success" icon="verified" title={t('التحقق بخطوتين شغّال', 'Two-step verification is on')}>{t('الحساب محمي بكود من تطبيق التحقق وقت الدخول.', 'An authenticator app protects your account at sign-in.')}</Notice>
        : <Notice tone="info" icon="shield" title={t('أمّن حسابك أكتر', 'Make your account safer')}>{t('فعّل تطبيق تحقق عشان تضيف خطوة أمان عند تسجيل الدخول.', 'Set up an authenticator app to add a second sign-in step.')}</Notice>)}
      {factors.error && <Failure error={factors.error} retry={() => void factors.refetch()} />}
      <Group title={t('تسجيل الدخول', 'Sign-in protection')}>
        <Setting id="change-password" icon="lock" title={t('غيّر كلمة السر', 'Change password')} disabled={busy} onClick={() => void password()} />
        <Switch id="two-factor" icon="verified" title={t('التحقق بخطوتين', 'Two-step verification')} subtitle={factors.isPending ? t('بنشوف حالة التحقق…', 'Checking status…') : factors.error ? t('تعذّر تحديد الحالة', 'Could not check status') : t('تطبيق التحقق', 'Authenticator app')} value={on} disabled={busy || !verified} onChange={(value) => void twoStep(value)} />
        {env.passkeys && keys.data?.map((key) => <Setting key={key.id} icon="fingerprint" title={key.friendly_name || t('مفتاح مرور', 'Passkey')} subtitle={t(`اتضاف ${f.date(new Date(key.created_at), true)}`, `Added ${f.date(new Date(key.created_at), true)}`)} trailing={<Remove label={t('شيل مفتاح المرور', 'Remove passkey')} onClick={() => void removeKey(key.id)} />} />)}
        {env.passkeys && keys.error && <Setting icon="refresh" title={t('حاول تحمل مفاتيح المرور تاني', 'Retry loading passkeys')} onClick={() => void keys.refetch()} />}
        {env.passkeys && <Setting id="passkeys" icon="addShield" title={t('ضيف مفتاح مرور', 'Add a passkey')} disabled={busy} onClick={() => void run(async () => { await account.addPasskey(); await keys.refetch(); }, t('اتضاف مفتاح المرور.', 'Passkey added.'))} />}
        {user.email && user.emailVerified && <Setting id="account-recovery" icon="mail" title={t('استرجاع الحساب بالإيميل', 'Email account recovery')} disabled={busy} onClick={() => void recover(user.email!)} />}
      </Group>
      <Group title={t('نشاط الحساب', 'Account activity')}>
        <Setting icon="devices" title={t('الجلسة الحالية', 'Current session')} subtitle={t('مسجل الدخول على الجهاز ده', 'Signed in on this device')} />
        {last && <Setting icon="history" title={t('آخر تسجيل دخول', 'Last sign-in')} subtitle={`${f.date(last, true)} · ${f.time(last)}`} />}
        <Setting id="sign-out-all" icon="devices" title={t('اخرج من كل الأجهزة', 'Sign out on all devices')} disabled={busy} onClick={() => void leave.signOutEverywhere()} />
      </Group>
      {setup && <AuthenticatorDialog setup={setup} onClose={(ok) => { setSetup(null); void factors.refetch(); if (ok) toast(t('اتفعّل التحقق بخطوتين.', 'Two-step verification is on.'), { tone: 'success' }); }} />}
    </>
  );
}
function AuthenticatorDialog({ setup, onClose }: { setup: { factorId: string; qr: string; secret: string }; onClose: (done: boolean) => void }) {
  const f = useFormat();
  const { t, n } = f;
  const check = useCodeCheck(6);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [passed, setPassed] = useState(false);
  // The picture arrives as raw SVG text; characters such as "#" have to be escaped before it can be an address.
  const drawing = setup.qr.slice(setup.qr.indexOf('<svg'));
  const image = setup.qr.includes('<svg') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing)}` : setup.qr;
  const submit = async (given = code) => {
    const value = given.trim();
    const problem = check(value);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try { await account.finishAuthenticator(setup.factorId, value); setPassed(true); await new Promise((done) => setTimeout(done, 1200)); onClose(true); } catch (failure) { setError(errorText(f, failure)); setBusy(false); }
  };
  const steps = [t('افتح تطبيق تحقق زي Google Authenticator أو Microsoft Authenticator.', 'Open an authenticator app such as Google Authenticator or Microsoft Authenticator.'), t('امسح الكود ده أو اكتب المفتاح.', 'Scan this code or type the key.'), t('اكتب الكود اللي ظهر في التطبيق.', 'Enter the code the app shows.')];
  return (
    <Dialog open busy={busy} onClose={() => onClose(false)} icon="verified" title={t('فعّل التحقق بخطوتين', 'Turn on two-step verification')} footer={<Button busy={busy} onClick={() => void submit()}>{t('فعّل', 'Turn on')}</Button>}>
      <ol className="space-y-1 text-[14.5px] text-muted">{steps.map((step, i) => <li key={step}>{n(i + 1)}. {step}</li>)}</ol>
      <img src={image} alt={t('كود المسح لتطبيق التحقق', 'Setup code for the authenticator app')} width={184} height={184} className="mx-auto my-4 size-[184px] rounded-control border border-line bg-white p-2" />
      <div className="mb-4 flex items-center gap-2 rounded-control bg-sunken ps-3">
        <code dir="ltr" className="min-w-0 flex-1 text-[14px] [overflow-wrap:anywhere]">{setup.secret}</code>
        <Button variant="ghost" size="sm" icon="copy" onClick={() => void navigator.clipboard.writeText(setup.secret).then(() => toast(t('اتنسخ المفتاح.', 'Key copied.'), { tone: 'success' }), () => undefined)}>{t('انسخ المفتاح', 'Copy key')}</Button>
      </div>
      <CodeInput label={t('كود تطبيق الأمان', 'Code from your security app')} value={code} status={passed ? 'passed' : busy ? 'checking' : error ? 'wrong' : 'idle'} message={passed ? t('تمام، الكود صح.', 'That is the right code.') : error || undefined} disabled={busy} onChange={(value) => { setCode(value); setError(''); }} onComplete={(value) => void submit(value)} />
    </Dialog>
  );
}

export function PrivacySettings() {
  const { t } = useFormat();
  const { active } = useSession();
  const router = useRouter();
  const { busy, run } = useRun();
  const download = async () => {
    if (!active) return router.push('/account/auth?next=/settings/privacy');
    if (!(await confirm({ icon: 'badge', title: t('تنزّل نسخة من بيانات الملف؟', 'Download profile data?'), message: t('الملف فيه بيانات تواصل شخصية. احفظه في مكان آمن.', 'This file contains personal contact information. Save it somewhere private.'), confirm: t('تنزيل', 'Download') }))) return;
    await run(async () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(await account.exportProfile(), null, 2)], { type: 'application/json' }));
      link.download = 'fen-profile.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    }, t('اتحفظ الملف.', 'File saved.'));
  };
  return (
    <SettingsPage title={t('مركز الخصوصية', 'Privacy Center')}>
      <Group title={t('الأذونات ومشاركة الموقع', 'Permissions and location sharing')}>
        <Setting icon="camera" title={t('الكاميرا والصور', 'Camera and photos')} subtitle={t('صوّر أو اختار صور للملف الشخصي وطلبات قطع الغيار.', 'Take or select photos for your profile and parts requests.')} />
        <Setting icon="mic" title={t('الميكروفون', 'Microphone')} subtitle={t('سجّل وصف للقطعة لما تختار البحث بالصوت.', 'Record a part description when you choose voice search.')} />
        <Setting icon="nearMe" title={t('الموقع', 'Location')} subtitle={t('بتختار منطقة البحث أو تشارك موقع على الخريطة بنفسك.', 'Choose a search area or share a map pin yourself.')} href="/settings/discovery?setting=discovery-area" />
      </Group>
      <Group title={t('بيانات حسابك', 'Your account data')}>
        <Setting id="privacy-policy" icon="shield" title={t('سياسة الخصوصية', 'Privacy policy')} href="/privacy" />
        <Setting id="profile-export" icon="copy" title={t('نزّل بيانات الملف الشخصي', 'Download profile data')} subtitle={t('بيانات الحساب والتواصل وتاريخ التسجيل.', 'Account details, contact information, and sign-up date.')} disabled={busy} onClick={() => void download()} />
        <Setting id="delete-account" icon="delete" danger title={t('حذف الحساب', 'Delete account')} href="/account/delete" />
      </Group>
      <Group title={t('النشاط على الجهاز', 'Activity on this device')}>
        <Setting icon="history" title={t('سجل البحث', 'Search history')} href="/settings/smart?setting=search-history" />
        <Setting icon="history" title={t('المنتجات اللي شوفتها', 'Recently viewed products')} href="/settings/store?setting=store-recent" />
      </Group>
    </SettingsPage>
  );
}

export function DeleteScreen() {
  const { t } = useFormat();
  const { ready, active } = useSession();
  const leave = useLeave();
  const [deleted, setDeleted] = useState(false);
  return (
    <Page title={t('حذف الحساب', 'Delete account')} back="/profile">
      {!ready ? <Loading rows={1} /> : (
        <Stage art="intro-nearby-stores"
          title={deleted ? t('حسابك اتحذف.', 'Your account was deleted.') : t('قبل ما تحذف حسابك', 'Before you delete your account')}
          text={deleted ? undefined : active ? t('الحذف نهائي ومش هينفع ترجع فيه. هنسألك مرة أخيرة قبل ما نحذف.', 'Deleting is permanent and cannot be undone. We will ask you once more before we do it.') : t('سجّل دخولك بالحساب اللي عايز تحذفه. هنطلب تأكيد قبل الحذف النهائي.', 'Sign in to the account you want to delete. We will ask you to confirm before deleting it for good.')}
          points={[['accountCircle', t('حسابك بيتحذف نهائي', 'Your account is deleted for good')], ['image', t('الملفات المرتبطة بيه بتتمسح', 'Its files are erased')], ['policy', t('ممكن تفضل سجلات من غير اسمك', 'Records without your name may remain')]]}
          actions={<>
            {deleted ? <ButtonLink href="/home" size="lg" icon="home">{t('ارجع للرئيسية', 'Back to home')}</ButtonLink> : active ? <Button variant="danger" size="lg" icon="delete" onClick={() => void leave.remove().then(setDeleted)}>{t('احذف حسابي', 'Delete my account')}</Button>
              : <ButtonLink href="/account/auth?next=/account/delete" size="lg" icon="login">{t('سجّل الدخول للحذف', 'Sign in to delete')}</ButtonLink>}
            <ButtonLink href="/privacy" variant="navy" size="lg" icon="lock">{t('الخصوصية', 'Privacy')}</ButtonLink>
          </>} />
      )}
    </Page>
  );
}
