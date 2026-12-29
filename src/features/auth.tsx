'use client';
import { useQuery } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfig, useFormat, useSession } from '@/app/providers';
import { BrandMark } from '@/components/brand';
import { CodeInput, type CodeStatus, Countdown, Mark } from '@/components/code-input';
import { EmailInput, PasswordLength, PhoneInput } from '@/components/fields';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Turbo } from '@/components/turbo';
import { Button, Field, Loading, Notice, PasswordInput, Pill, Segmented } from '@/components/ui';
import * as account from '@/lib/account';
import { cn } from '@/lib/cn';
import { env } from '@/lib/env';
import { errorText, FenError } from '@/lib/errors';
import { normalizedPhone, validPhone } from '@/lib/format';
import { safeNext } from '@/lib/paths';
import { supabase } from '@/lib/supabase';
import { characters, emailCodeLength, inboxOf, isEmail, minimumPassword } from '@/lib/validate';

type Step = 'login' | 'register' | 'forgot' | 'emailCode' | 'confirm' | 'mfa';
const codeSteps: Step[] = ['emailCode', 'confirm', 'mfa'];
const depth: Record<Step, number> = { login: 0, register: 1, forgot: 1, emailCode: 2, confirm: 2, mfa: 3 };

export function useCountdown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [until]);
  const start = useCallback(() => {
    setNow(Date.now());
    setUntil(Date.now() + 60_000);
  }, []);
  return [seconds, start] as const;
}

/** The turbo beside the form on wide screens and above it on phones. "running" keeps its wheel turning. */
export function AuthLayout({ heading, subtitle, icon, title, step, from = 1, running, centred, passed, children }: {
  heading: string; subtitle?: string; icon?: IconName; title: string; /** Changes with every step, which then slides in from the side it leads to. */ step?: string; from?: 1 | -1; running?: boolean; /** For a step with a single thing to do. */ centred?: boolean; /** The code was right: the picture above it says so too. */ passed?: boolean; children: React.ReactNode;
}) {
  const { t } = useFormat();
  const router = useRouter();
  const top = useRef<HTMLHeadingElement>(null);
  const before = useRef(step);
  useEffect(() => {
    if (before.current === step) return;
    before.current = step;
    // The button that was pressed is gone, so reading and tabbing go on from the new step. A code box takes the focus itself.
    if (!document.activeElement?.closest('form')) top.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);
  return (
    <main id="page" tabIndex={-1} className="grid min-h-dvh grid-rows-[auto_1fr] bg-surface focus:outline-none lg:grid-cols-[minmax(0,11fr)_minmax(0,10fr)] lg:grid-rows-1 lg:bg-canvas">
      <div className="relative isolate h-[272px] overflow-hidden bg-[#0c111f] text-white lg:h-auto">
        <Turbo running={running} className="-z-10" />
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-28 bg-gradient-to-b from-[#0c111f] to-transparent lg:hidden" />
        <div className="p-5 lg:p-12 xl:p-14">
          <Link href="/home" className="flex w-fit items-center gap-3 rounded-control text-[17px] font-bold"><BrandMark size={40} />{t('موجود فين؟', 'Mawgood Fen')}</Link>
          <div className="enter mt-[clamp(1.5rem,7vh,4.5rem)] max-w-[30rem] max-lg:hidden [@media(max-height:620px)]:hidden">
            <p className="text-balance text-[clamp(1.9rem,2.9vw,2.9rem)] font-bold leading-[1.3]">{t('أسهل طريقة تلاقي بيها قطعة غيار عربيتك.', 'Find the spare part your car needs.')}</p>
            <p className="mt-3 max-w-[26rem] text-[16.5px] text-[#b9c0d4]">{t('ابعت طلب واحد واستقبل عروض من التجار القريبين منك.', 'Send one request and get offers from merchants near you.')}</p>
          </div>
        </div>
      </div>
      <div className="relative z-10 -mt-7 flex flex-col rounded-t-[28px] bg-surface px-5 pb-5 pt-3 sm:px-8 lg:mt-0 lg:rounded-none lg:bg-canvas lg:px-10 lg:py-6">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" icon="back" className="-ms-3" onClick={() => router.push('/home')}>{t('الرئيسية', 'Home')}</Button>
          <p className="ms-auto text-[13.5px] font-medium text-muted">{title}</p>
        </div>
        <div className="mx-auto my-auto w-full max-w-[440px] py-6 lg:max-w-[500px]">
          <div key={step} style={{ '--from': from } as React.CSSProperties} className="step lg:rounded-hero lg:bg-surface lg:p-9 lg:shadow-soft xl:p-10">
            <div className={cn('mb-6 lg:mb-7', centred && 'text-center')}>
              {passed ? <Mark passed className="mx-auto mb-4 size-16" /> : icon && <span className={cn('pop mb-4 block w-fit', centred && 'mx-auto')}><IconTile name={icon} size={centred ? 64 : 52} /></span>}
              <h1 ref={top} tabIndex={-1} className="text-[28px] focus:outline-none lg:text-[34px]">{heading}</h1>
              {subtitle && <p className="mt-1.5 text-[15px] text-muted lg:text-[16px]">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
        <p className="text-center"><Link href="/privacy" className="inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-muted hover:text-primary hover:underline"><Icon name="lock" size={14} />{t('الخصوصية', 'Privacy')}</Link></p>
      </div>
    </main>
  );
}

export const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);
/** Buttons as tall as the fields they stand with. */
const tall = 'h-14 rounded-[16px]';
const Or = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-3 text-[13px] text-muted"><span className="h-px flex-1 bg-line" />{children}<span className="h-px flex-1 bg-line" /></div>
);

const wrongCode = (error: unknown) => {
  const e = error as { code?: string; message?: string };
  return ['otp_expired', 'invalid', 'mfa_verification_failed', 'expired'].some((part) => `${e.code ?? ''} ${e.message ?? ''}`.toLowerCase().includes(part));
};
const passed = () => new Promise((done) => setTimeout(done, document.documentElement.classList.contains('still') ? 900 : 1500));

export function AuthScreen() {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const query = useSearchParams();
  const session = useSession();
  const config = useConfig();
  const next = safeNext(query.get('next'));
  const google = useQuery({ queryKey: ['google-enabled'], queryFn: account.googleEnabled, staleTime: Infinity });
  const [step, setStep] = useState<Step>(query.get('mode') === 'register' ? 'register' : 'login');
  const [from, setFrom] = useState<1 | -1>(1);
  const [withCode, setWithCode] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<CodeStatus>('idle');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [left, setLeft] = useState<Partial<Record<'email' | 'phone' | 'password', boolean>>>({});
  const form = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>(query.get('error') ? new FenError(query.get('error')!) : null);
  const [seconds, startCountdown] = useCountdown();
  const codeStep = codeSteps.includes(step);
  const digits = step === 'mfa' ? 6 : emailCodeLength;

  const go = (to: Step, note = '') => {
    setFrom(depth[to] < depth[step] ? -1 : 1);
    setStep(to);
    setMessage(note);
    setError(null);
    setPassword('');
    setCode('');
    setStatus('idle');
    setTried(false);
    setLeft({});
  };
  const finish = () => router.replace(next === '/home' && !query.get('next') ? '/profile' : next);
  const waitingForFactor = session.secondFactor && step !== 'mfa' && !busy;
  useEffect(() => {
    if (waitingForFactor) go('mfa');
  }, [waitingForFactor]);

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      await action();
    } catch (failure) {
      if (codeStep && wrongCode(failure)) setStatus('wrong');
      else {
        setStatus('idle');
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  };
  const afterSignIn = async () => {
    if (await account.secondFactorPending()) go('mfa');
    else finish();
  };
  const check = async (verify: () => Promise<unknown>) => {
    setStatus('checking');
    await verify();
    setStatus('passed');
    await passed();
  };

  const mail = email.trim();
  const mobile = normalizedPhone(phone);
  const needsPassword = step === 'register' || (step === 'login' && !withCode);
  const problems = {
    email: ['login', 'register', 'forgot'].includes(step) && !isEmail(mail) ? t('اكتب إيميل بالشكل ده name@example.com.', 'Enter an email like name@example.com.') : '',
    phone: step === 'register' && !validPhone(mobile) ? t('اكتب رقم موبايل صحيح.', 'Enter your mobile number, like 01001234567.') : '',
    password: !needsPassword ? '' : step === 'login'
      ? password ? '' : t('اكتب كلمة السر.', 'Enter your password.')
      : characters(password) >= minimumPassword ? '' : n(t('كلمة السر لازم تكون 10 حروف أو أرقام أو رموز على الأقل.', 'Your password needs at least 10 characters.')),
  };

  // A field says what is wrong with it once it has been left with something in it, or once the form was sent.
  const wrong = (field: keyof typeof problems) => (tried || left[field]) && problems[field];
  const leaving = (field: keyof typeof problems, value: string) => (event: React.FocusEvent) => {
    // Not on the way to a button: the note would push it away from under the finger.
    if (value && !(event.relatedTarget instanceof HTMLButtonElement)) setLeft((now) => ({ ...now, [field]: true }));
  };

  const submit = (typed = code) => {
    setTried(true);
    if (codeStep ? typed.length !== digits : Object.values(problems).some(Boolean)) {
      // To the first field that needs something, once it is marked.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('input[aria-invalid]')?.focus());
      return;
    }
    if (step === 'register' && !config.registration) return setError(new FenError('REGISTRATION_DISABLED'));
    void run(async () => {
      switch (step) {
        case 'login':
          if (withCode) {
            await account.sendEmailCode(mail);
            go('emailCode');
          } else {
            await account.signIn(mail, password);
            go('emailCode', t(`كلمة السر صح. بعتنالك كود على ${mail} عشان نتأكد إنه انت.`, `Password correct. We emailed a code to ${mail} to make sure it is you.`));
          }
          setTarget(mail);
          return startCountdown();
        case 'register':
          if (await account.register(mail, password, mobile)) return afterSignIn();
          setTarget(mail);
          go('confirm');
          return startCountdown();
        case 'forgot':
          await account.sendPasswordReset(mail);
          return go('login', t('لو الإيميل ده عليه حساب، هنبعتلك لينك تغيّر بيه كلمة السر.', 'If you have an account, we will email you a link to change your password.'));
        case 'emailCode':
          await check(() => account.verifyEmailCode(target, typed));
          return afterSignIn();
        case 'confirm':
          await check(() => account.verifySignupCode(target, typed));
          return afterSignIn();
        case 'mfa':
          await check(() => account.verifySecondFactor(typed));
          await session.refresh();
          return finish();
      }
    });
  };
  const resend = () =>
    run(async () => {
      if (step === 'emailCode') await account.sendEmailCode(target);
      else await account.resendSignupCode(target);
      startCountdown();
    });
  const withGoogle = () =>
    run(async () => {
      await account.signInWithGoogle(next);
      // The page is leaving for Google: stay busy until it does.
      await new Promise((done) => setTimeout(done, 8000));
    });

  const copy: Record<Step, [string, string, IconName?]> = {
    login: [t('أهلاً بيك تاني', 'Welcome back'), t('سجّل دخولك عشان تتابع طلباتك وعروضك.', 'Sign in to follow your requests and offers.')],
    register: [t('اعمل حساب جديد', 'Create your account'), t('حساب واحد عشان تطلب قطع وتستقبل عروض من المحلات القريبة.', 'Sign up to ask nearby stores for parts and get prices.')],
    forgot: [t('نسيت كلمة السر؟', 'Reset your password'), t('هنبعتلك رابط على إيميلك تغيّر بيه كلمة السر.', 'We will email you a link to reset your password.'), 'key'],
    emailCode: [t('شوف إيميلك', 'Check your email'), n(t('بعتنالك كود من 8 أرقام. اكتبه هنا.', 'We sent you an 8-digit code. Enter it below.')), 'mailUnread'],
    confirm: [t('شوف إيميلك', 'Check your email'), n(t('بعتنالك كود من 8 أرقام. اكتبه هنا.', 'We sent you an 8-digit code. Enter it below.')), 'mailUnread'],
    mfa: [t('تأمين الحساب بخطوتين', 'Two-step verification'), t('اكتب الكود من تطبيق التحقق على موبايلك.', 'Enter the code from your security app.'), 'verified'],
  };
  const [heading, subtitle, icon] = copy[step];
  const useEmail = config.loginMethods.includes('email');
  const useGoogle = config.loginMethods.includes('google') && google.data === true;
  const login = step === 'login';
  const inbox = step === 'emailCode' || step === 'confirm' ? inboxOf(target) : null;
  const codeLabel = step === 'mfa' ? t('كود تطبيق الأمان', 'Code from your security app') : t('كود الإيميل', 'Email code');

  let body: React.ReactNode;
  if (!session.ready) body = <Loading rows={2} />;
  else if (session.active && step !== 'mfa' && !busy) body = <Button block size="lg" onClick={finish}>{t('افتح حسابك', 'Open your account')}</Button>;
  else if (step === 'register' && !config.registration) {
    body = <Notice tone="warning" title={t('التسجيل متوقف مؤقتًا.', 'Registration is temporarily paused.')} action={<Button size="sm" variant="outline" onClick={() => go('login')}>{t('تسجيل الدخول', 'Sign in')}</Button>} />;
  } else {
    const googleButton = useGoogle && (login || step === 'register') && (
      <Button variant="outline" size="lg" block className={tall} disabled={busy} onClick={() => void withGoogle()}><GoogleLogo />{step === 'register' ? t('اشترك بحساب جوجل', 'Sign up with Google') : t('كمّل بحساب جوجل', 'Continue with Google')}</Button>
    );
    const passkeyButton = env.passkeys && login && 'PublicKeyCredential' in window && (
      <Button variant="outline" size="lg" block className={tall} icon="fingerprint" disabled={busy} onClick={() => void run(async () => {
        const { error: failure } = await supabase().auth.signInWithPasskey();
        if (failure) throw failure;
        await afterSignIn();
      })}>{t('ادخل بمفتاح المرور', 'Sign in with a passkey')}</Button>
    );
    const others = [googleButton, passkeyButton].filter(Boolean);
    body = (
      <form ref={form} noValidate className="step-rows space-y-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        {codeStep && target && step !== 'mfa' && <p className="-mt-3 text-center"><Pill icon="mail" className="max-w-full px-3.5 py-2 text-[13.5px]"><span className="ltr-text truncate">{target}</span></Pill></p>}
        {others.length > 0 && <div className={cn('grid gap-2.5', others.length > 1 && 'sm:grid-cols-2')}>{googleButton}{passkeyButton}</div>}
        {others.length > 0 && useEmail && <Or>{t('أو بالإيميل', 'or with email')}</Or>}
        {login && useEmail && (
          <Segmented quiet label={t('طريقة الدخول', 'Sign-in method')} value={withCode ? 'code' : 'password'} onChange={(value) => { setWithCode(value === 'code'); setError(null); }}
            options={[['password', t('بكلمة السر', 'With password')], ['code', t('بكود على البريد', 'With email code')]]} />
        )}
        {(step === 'register' || step === 'forgot' || (login && useEmail)) && (
          <Field label={t('الإيميل', 'Email address')} error={wrong('email')}>
            <EmailInput value={email} disabled={busy} enterKeyHint={needsPassword ? 'next' : 'go'} onChange={setEmail} onBlur={leaving('email', email)} />
          </Field>
        )}
        {step === 'register' && (
          <Field label={t('رقم الموبايل', 'Mobile number')} hint={t('رقم للتواصل معاك', 'A number we can reach you on')} error={wrong('phone')}>
            <PhoneInput value={phone} disabled={busy} enterKeyHint="next" onChange={setPhone} onBlur={leaving('phone', phone)} />
          </Field>
        )}
        <AnimatePresence initial={false}>{needsPassword && (step === 'register' || useEmail) && (
          <motion.div key="password" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }} exit={{ height: 0, opacity: 0, overflow: 'hidden' }} className="overflow-hidden"><Field label={t('كلمة السر', 'Password')} error={wrong('password')}
            hint={step === 'register' ? <PasswordLength value={password} /> : undefined}
            action={login && <button type="button" className="min-h-8 text-[13.5px] font-semibold text-primary hover:underline" onClick={() => go('forgot')}>{t('نسيت كلمة السر؟', 'Forgot password?')}</button>}>
            <PasswordInput large icon="lock" enterKeyHint="go" autoComplete={login ? 'current-password' : 'new-password'} value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} />
          </Field></motion.div>
        )}</AnimatePresence>
        {codeStep && (
          <CodeInput key={step} length={digits} value={code} label={codeLabel} status={status} disabled={busy} onComplete={submit} onChange={(value) => { setCode(value); setStatus('idle'); }}
            message={status === 'passed' ? t('تمام، الكود صح.', 'That is the right code.') : status === 'wrong' ? t('الكود غلط. جرّب تاني.', 'Wrong code. Try again.') : status === 'checking' ? t('بنتأكد من الكود…', 'Checking the code…') : tried && code.length < digits ? n(t(`اكتب الكود اللي من ${digits} أرقام.`, `Enter the ${digits}-digit code.`)) : codeLabel} />
        )}
        {message && <Notice tone="success">{message}</Notice>}
        {error ? <Notice tone="danger" className="nudge">{errorText(f, error)}</Notice> : null}
        {(!login || useEmail) && (
          <Button type="submit" size="lg" block busy={busy} className={tall}>
            {login ? (withCode ? t('ابعث الكود', 'Send code') : t('دخول', 'Sign in')) : step === 'register' ? t('سجّل', 'Register') : step === 'forgot' ? t('ابعث الرابط', 'Send reset link') : t('أكد الكود', 'Check code')}
          </Button>
        )}
        {inbox && <a href={inbox[1]} target="_blank" rel="noreferrer" className={cn('press flex items-center justify-center gap-2 border border-line-strong text-[15px] font-semibold hover:bg-sunken', tall)}><Icon name="mail" size={19} />{t(`افتح ${inbox[0]}`, `Open ${inbox[0]}`)}</a>}
        {(step === 'emailCode' || step === 'confirm') && <p className="text-balance text-center text-[13.5px] text-muted">{t('مش لاقي الرسالة؟ بص في الرسايل غير المرغوبة (Spam).', 'Can’t find it? Look in your spam folder.')}</p>}
        {codeStep && step !== 'mfa' && (
          <Button variant="ghost" size="sm" block disabled={busy || seconds > 0} onClick={() => void resend()}>
            {seconds > 0 && <Countdown seconds={seconds} />}
            {seconds === 0 ? t('ابعث الكود تاني', 'Resend code') : `${t('ابعث تاني بعد', 'Resend in')} ${f.count(seconds, { one: 'ثانية', two: 'ثانيتين', few: 'ثواني', many: 'ثانية' }, ['second', 'seconds'])}`}
          </Button>
        )}
        {login && !useEmail && !googleButton && <Notice tone="warning">{t('تسجيل الدخول مش متاح دلوقتي.', 'Sign-in is currently unavailable.')}</Notice>}
        {login ? (
          <div className="space-y-1 text-center">
            {config.registration && useEmail && <p className="text-[14.5px] text-muted">{t('جديد على موجود فين؟', 'New to Mawgood Fen?')} <button type="button" className="min-h-11 font-semibold text-primary hover:underline" onClick={() => go('register')}>{t('اعمل حساب جديد', 'Create an account')}</button></p>}
            <Button variant="ghost" size="sm" onClick={() => router.push('/home')}>{t('كمّل كضيف', 'Continue as guest')}</Button>
          </div>
        ) : step === 'mfa' ? (
          <Button variant="ghost" size="sm" block disabled={busy} onClick={() => void run(async () => { await account.signOut(); go('login'); })}>{t('الغي واخرج من حسابك', 'Cancel and sign out')}</Button>
        ) : (
          <>
          {/* Supabase sends nothing to an address that already has an account, and does not say so. */}
          {step === 'confirm' && (
            <div className="rounded-control bg-sunken px-4 py-3 text-center text-[14px]">
              <p className="text-muted">{t('لو عندك حساب بالإيميل ده، حتى لو من جوجل، مش هيوصلك كود تسجيل.', 'If this email already has an account, even through Google, no sign-up code will come.')}</p>
              <button type="button" disabled={busy} className="min-h-11 font-semibold text-primary hover:underline" onClick={() => { go('login'); setWithCode(true); }}>{t('ادخل على حسابك', 'Sign in to your account')}</button>
            </div>
          )}
          <Button variant="ghost" size="sm" block disabled={busy} onClick={() => go(step === 'confirm' ? 'register' : 'login')}>
            {codeStep ? t('غيّر الإيميل', 'Change email') : t('ارجع لتسجيل الدخول', 'Back to sign in')}
          </Button>
          </>
        )}
      </form>
    );
  }
  return <AuthLayout title={t('حساب موجود فين؟', 'Mawgood Fen account')} heading={heading} subtitle={subtitle} icon={icon} step={step} from={from} centred={codeStep} passed={status === 'passed'} running={busy || status === 'checking' || status === 'passed'}>{body}</AuthLayout>;
}

export function ResetScreen() {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const session = useSession();
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const short = characters(password) < minimumPassword;
  const save = async () => {
    setTried(true);
    if (short) return;
    setBusy(true);
    setError(null);
    try {
      await account.setPassword(password);
      session.endRecovery();
      router.replace('/profile');
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  };
  return (
    <AuthLayout title={t('تغيير كلمة السر', 'Reset password')} heading={t('اكتب كلمة مرور جديدة', 'Choose a new password')} subtitle={t('اختار كلمة مرور جديدة لحسابك.', 'Choose a new password for your account.')} icon="lockReset" running={busy}>
      {!session.ready ? <Loading rows={1} /> : !session.recovery && !busy ? (
        <Notice tone="danger" action={<Button size="sm" variant="outline" onClick={() => router.push('/account/auth')}>{t('تسجيل الدخول', 'Sign in')}</Button>}>
          {t('افتح لينك تغيير كلمة السر من إيميلك على نفس المتصفح اللي طلبته منه.', 'Open the password link from your email in the same browser you asked for it from.')}
        </Notice>
      ) : (
        <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label={t('كلمة السر', 'Password')} error={tried && short && n(t('كلمة السر لازم تكون 10 حروف أو أرقام أو رموز على الأقل.', 'Your password needs at least 10 characters.'))}
            hint={<PasswordLength value={password} />}>
            <PasswordInput large icon="lock" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error ? <Notice tone="danger">{errorText(f, error)}</Notice> : null}
          <Button type="submit" size="lg" block busy={busy} className={tall}>{t('احفظ كلمة السر', 'Save password')}</Button>
        </form>
      )}
    </AuthLayout>
  );
}

/** Email links and Google come back here. Supabase finishes the sign-in, then the person goes where they were heading. */
export function CallbackScreen() {
  const { t } = useFormat();
  const router = useRouter();
  const query = useSearchParams();
  const { ready, user, recovery } = useSession();
  const [late, setLate] = useState(false);
  const failure = query.get('error');
  const hash = query.get('token_hash');
  const reset = query.get('type') === 'recovery';
  const [opening, setOpening] = useState(hash !== null);
  const [broken, setBroken] = useState('');
  const opened = useRef(false);
  useEffect(() => {
    if (!hash || !ready || opened.current) return;
    opened.current = true;
    // Whoever is signed in already has nothing to prove, and a link never swaps one account for another.
    const work = user && !reset ? Promise.resolve() : account.openEmailLink(hash, reset ? 'recovery' : 'email');
    work.then(() => setOpening(false), (problem) => setBroken(wrongCode(problem) ? 'LINK_EXPIRED' : 'LINK_FAILED'));
  }, [hash, ready, user, reset]);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 6000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (broken) router.replace(`/account/auth?error=${broken}`);
    else if (failure && query.get('error_code') === 'otp_expired') router.replace('/account/auth?error=LINK_EXPIRED');
    else if (failure) router.replace(`/account/auth?error=${/denied|cancel/i.test(`${failure} ${query.get('error_description')}`) ? 'OAUTH_CANCELLED' : 'OAUTH_FAILED'}`);
    else if (opening) return;
    else if (ready && user) router.replace(recovery ? '/account/reset' : safeNext(query.get('next') ?? '/profile'));
    else if (late) router.replace('/account/auth?error=OAUTH_FAILED');
  }, [broken, opening, failure, ready, user, recovery, late, query, router]);
  return <AuthLayout running title={t('حساب موجود فين؟', 'Mawgood Fen account')} heading={t('بنكمّل تسجيل دخولك…', 'Finishing your sign-in…')}><Loading rows={1} /></AuthLayout>;
}
