'use client';
import { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { useFormat } from '@/app/providers';
import { asciiDigits, normalizedPhone, validPhone } from '@/lib/format';
import { characters, isEmail, minimumPassword, nearEmail } from '@/lib/validate';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import { Input, Tick } from './ui';

type Control = Omit<React.ComponentProps<'input'>, 'value' | 'onChange'> & { value: string; onChange: (value: string) => void; large?: boolean };

/** An email address: a tick once it is complete, and a way to put right a slip like "gmial.com". */
export function EmailInput({ value, onChange, ...props }: Control) {
  const { t } = useFormat();
  const mail = value.trim();
  const meant = nearEmail(mail);
  return (
    <>
      <Input large icon="atSign" type="email" dir="ltr" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="name@example.com" className="pe-12" {...props} value={value} onChange={(e) => onChange(e.target.value)} end={<Tick on={isEmail(mail) && !meant} />} />
      {meant && (
        <p role="status" className="flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-muted">{t('تقصد', 'Did you mean')}
          <span><button type="button" className="ltr-text min-h-8 font-semibold text-primary hover:underline" disabled={props.disabled} onClick={() => onChange(meant)}>{meant}</button>{t('؟', '?')}</span>
        </p>
      )}
    </>
  );
}

const Egypt = () => (
  <svg viewBox="0 0 24 16" width="24" height="16" className="flex-none rounded-[3px] shadow-[0_0_0_1px_rgb(14_18_34/.12)]">
    <path fill="#ce1126" d="M0 0h24v5.4H0z" /><path fill="#fff" d="M0 5.3h24v5.4H0z" /><path fill="#111" d="M0 10.6h24V16H0z" />
    <path fill="#c09300" d="M12 6.1c.5 0 .7.3.7.7l1.6-.5-.3 2.6-1 .5.3.6h-2.6l.3-.6-1-.5-.3-2.6 1.6.5c0-.4.2-.7.7-.7z" />
  </svg>
);

const abroad = (value: string) => /^\+(?!20)/.test(value) && value !== '+2';
/** 01001234567 as 010 0123 4567, the way it is read out. */
const spaced = (saved: string) => {
  const value = saved.replace(/^\+20(?=1[0125]\d{8}$)/, '0');
  if (value.startsWith('+')) return value;
  const at = value.startsWith('0') ? [3, 7] : [3, 6];
  return [value.slice(0, at[0]), value.slice(at[0], at[1]), value.slice(at[1])].filter(Boolean).join(' ');
};
const digitsIn = (text: string) => text.replace(/[^\d+]/g, '').length;

/** A mobile number. Egyptian ones may be typed, pasted or filled in with or without 0, 20 or +20; others start with their +. */
export function PhoneInput({ value, onChange, ref, ...props }: Control) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!);
  const caret = useRef<number | null>(null);
  const shown = spaced(value);
  // The spaces move as digits come and go; the caret stays behind the digit it was at.
  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    let at = 0;
    for (let seen = 0; at < shown.length && seen < caret.current; at++) if (shown[at] !== ' ') seen++;
    input.current.setSelectionRange(at, at);
    caret.current = null;
  });
  const other = abroad(value);
  return (
    <Input ref={input} large type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="010 0123 4567" className={cn('pe-12 tabular-nums tracking-[.02em]', other ? 'ps-12' : 'ps-[104px]')} {...props} value={shown}
      onChange={(e) => {
        const text = asciiDigits(e.target.value).trimStart();
        const plus = /^(\+|00)/.test(text);
        let next = (plus ? '+' : '') + text.replace(/^00/, '').replace(/\D/g, '').slice(0, 15);
        // "+20" already stands in front.
        const own = /^\+?200?(1[0125]\d{8})$/.exec(next);
        if (own) next = `0${own[1]}`;
        const before = asciiDigits(e.target.value.slice(0, e.target.selectionStart ?? undefined));
        caret.current = own ? next.length : Math.min(digitsIn(before), next.length);
        // The same number again would not draw anything, so the caret is only kept when something changes.
        if (next === value && spaced(next) === e.target.value) caret.current = null;
        onChange(next);
      }}
      start={other ? <Icon name="phone" size={20} className="pointer-events-none absolute inset-y-0 start-4 my-auto text-muted transition-colors" />
        : <span aria-hidden className="pointer-events-none absolute inset-y-0 start-0 flex items-center gap-2 ps-4 text-[16px] font-medium text-muted"><Egypt />+20<span className="ms-1.5 h-6 w-px bg-line-strong" /></span>}
      end={<Tick on={validPhone(normalizedPhone(value))} />} />
  );
}

/** How far a new password is from long enough. Length is the only rule there is, so nothing else is judged. */
export function PasswordLength({ value }: { value: string }) {
  const f = useFormat();
  const typed = characters(value);
  const left = minimumPassword - typed;
  return (
    <span className="block pt-1">
      <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line">
        <span className={cn('block h-full origin-left rounded-full transition-[scale,background-color] duration-300 rtl:origin-right', left > 0 ? 'bg-control-line' : 'bg-success')} style={{ scale: `${Math.min(1, typed / minimumPassword)} 1` }} />
      </span>
      <span className={cn('mt-1.5 flex items-center gap-1.5', left <= 0 && 'font-medium text-success')}>
        {left <= 0 ? <><Icon name="checkCircle" size={15} />{f.t('تمام، الطول كفاية.', 'Good, that is long enough.')}</>
          : typed ? f.t(`فاضل ${f.count(left, { one: 'حرف', two: 'حرفين', few: 'حروف', many: 'حرف' }, ['character', 'characters'])}`, `${f.count(left, { one: 'حرف', two: 'حرفين', few: 'حروف', many: 'حرف' }, ['character', 'characters'])} to go`)
          : f.n(f.t('10 حروف أو أرقام أو رموز على الأقل', 'Use at least 10 characters'))}
      </span>
    </span>
  );
}
