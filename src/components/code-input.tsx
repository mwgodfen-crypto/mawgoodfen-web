'use client';
import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { useFormat } from '@/app/providers';
import { asciiDigits } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

const never = () => () => undefined;
/** The code inside a copied text: "12345678", "1234 5678" or a whole sentence with it. */
export const codeIn = (text: string, length: number): string | null => {
  const plain = asciiDigits(text);
  const digits = plain.replace(/\D/g, '');
  return digits.length === length ? digits : (plain.match(/\d+/g)?.find((run) => run.length === length) ?? null);
};

export type CodeStatus = 'idle' | 'checking' | 'wrong' | 'passed';
const box = {
  wrong: 'border-error bg-error/5 text-error',
  passed: 'code-passed border-success bg-success-bg text-success',
  checking: 'border-primary/50 bg-surface',
  active: 'z-10 -translate-y-0.5 border-primary bg-surface shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-primary)_18%,transparent),0_14px_24px_-14px_color-mix(in_srgb,var(--color-primary)_70%,transparent)]',
  filled: 'border-control-line bg-surface shadow-[0_8px_16px_-12px_rgb(14_18_34/.4)]',
  empty: 'border-line-strong bg-sunken',
};
/** One box for each digit over one real input, so paste, autofill and screen readers all work. */
export function CodeInput({ value, onChange, onComplete, status = 'idle', label, message, disabled, length = 6 }: { value: string; /** 6 for an authenticator app, `emailCodeLength` for an emailed code. */ length?: number; onChange: (value: string) => void; onComplete?: (value: string) => void; status?: CodeStatus; label: string; message?: string | null; /** Keeps the place, so a wrong code can be typed over at once. */ disabled?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { t } = useFormat();
  const canPaste = useSyncExternalStore(never, () => typeof navigator.clipboard?.readText === 'function', () => false);
  const [nothing, setNothing] = useState(false);
  const fill = (next: string) => {
    setNothing(false);
    onChange(next);
    if (next.length === length && next !== value) onComplete?.(next);
  };
  const paste = async () => {
    input.current?.focus();
    // The browser asks first, or shows its own "Paste" bubble, as on an iPhone. Turning that down is no error.
    const text = await navigator.clipboard.readText().catch(() => null);
    if (text === null) return;
    const found = codeIn(text, length);
    if (found) fill(found); else setNothing(true);
  };
  const look = (i: number): keyof typeof box => status !== 'idle' ? status : i === Math.min(value.length, length - 1) && !disabled ? 'active' : value[i] ? 'filled' : 'empty';
  return (
    <div>
      <label htmlFor={id} className="sr-only">{label}</label>
      <div dir="ltr" className="relative" onClick={() => input.current?.focus()}>
        <div aria-hidden className={cn('flex items-center justify-between', length > 6 ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2', status === 'wrong' && 'animate-[fen-shake_.35s]', status === 'checking' && 'code-checking')}>
          {Array.from({ length }, (_, i) => [
            i === length / 2 && <span key="dash" className="h-[3px] w-1.5 flex-none rounded-full bg-line-strong sm:w-3" />,
            <span key={i} style={{ '--i': i } as React.CSSProperties} className={cn('relative grid h-[62px] min-w-0 max-w-[60px] flex-1 place-items-center overflow-hidden border-[1.5px] font-bold tabular-nums transition-[border-color,background-color,box-shadow,translate] duration-200 sm:h-[68px] sm:text-[28px]', length > 6 ? 'rounded-[12px] text-[22px] sm:rounded-[14px]' : 'rounded-[16px] text-[26px]', box[look(i)])}>
              {value[i] ? <span key={value[i]} className="pop">{value[i]}</span> : look(i) === 'active' && <span className="caret h-7 w-[2.5px] rounded-full bg-primary" />}
            </span>,
          ])}
        </div>
        <input ref={input} id={id} autoFocus inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" value={value} readOnly={disabled} aria-invalid={status === 'wrong' || undefined} aria-describedby={`${id}-note`}
          // Digits are only ever added or taken at the end, as the boxes show it.
          onSelect={(event) => { const { value: text, selectionStart: from, selectionEnd: to } = event.currentTarget; if (from === to && from !== text.length) event.currentTarget.setSelectionRange(text.length, text.length); }}
          onChange={(event) => {
            const typed = asciiDigits(event.target.value).replace(/\D/g, '');
            // After a wrong code the next digit starts a new one.
            const next = (status === 'wrong' && typed.length > length && typed.startsWith(value) ? typed.slice(length) : typed).slice(0, length);
            fill(next);
          }}
          // A pasted code replaces what was there, also when it was copied with some words around it.
          onPaste={(event) => { const found = codeIn(event.clipboardData.getData('text'), length); if (found) { event.preventDefault(); fill(found); } }}
          // Clear, not see-through: an iPhone offers no "Paste" in a field whose opacity is 0.
          className="code-field absolute inset-0 size-full cursor-text" />
      </div>
      {/* As tall with an answer as without one, so nothing below moves when it comes. */}
      <div id={`${id}-note`} role="status" className="mt-3 grid min-h-11 place-items-center text-center text-[13.5px] text-muted">
        {status === 'wrong' || status === 'passed' ? <Verdict key={status} passed={status === 'passed'}>{message ?? label}</Verdict> : nothing ? t('مفيش كود منسوخ. انسخه من الإيميل الأول.', 'No code was copied. Copy it from the email first.') : message ?? label}
      </div>
      {canPaste && status !== 'passed' && <button type="button" disabled={disabled} onClick={() => void paste()} className="press mx-auto flex min-h-11 items-center gap-2 rounded-full bg-primary/10 px-5 text-[14.5px] font-semibold text-primary"><Icon name="paste" size={17} />{t('الصق الكود', 'Paste code')}</button>}
    </div>
  );
}

/** The answer to a code. A right one lands and draws its tick; a wrong one drops in, draws its cross and shakes its head. */
function Verdict({ passed, children }: { passed: boolean; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 rounded-full py-1.5 pe-4 ps-1.5 text-[14.5px] font-semibold', passed ? 'verdict-right bg-success-bg text-success' : 'verdict-wrong bg-error/10 text-error')}>
      <Mark passed={passed} className="size-8 flex-none" />
      <span className="verdict-text">{children}</span>
    </span>
  );
}
/** A disc that fills, a ring that leaves it, and the tick or cross drawn inside. */
export const Mark = ({ passed, className }: { passed: boolean; className?: string }) => (
  <svg aria-hidden viewBox="0 0 32 32" className={cn('mark overflow-visible', passed ? 'text-success' : 'text-error', className)}>
    {passed && <circle className="mark-ring" cx="16" cy="16" r="15" fill="none" stroke="currentColor" strokeWidth="2" />}
    <circle className="mark-disc" cx="16" cy="16" r="16" fill="currentColor" />
    <g fill="none" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className="stroke-surface">
      {passed ? <path className="mark-line" pathLength="1" d="m9.5 16.6 4.4 4.4 8.8-9.4" /> : <><path className="mark-line" pathLength="1" d="m11 11 10 10" /><path className="mark-line [--d:.14s]" pathLength="1" d="M21 11 11 21" /></>}
    </g>
  </svg>
);

/** The seconds left before a code can be sent again, as a ring that runs out. */
export function Countdown({ seconds, of = 60 }: { seconds: number; of?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" className="-rotate-90">
      <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-line-strong" />
      <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - seconds / of} className="stroke-primary transition-[stroke-dashoffset] duration-1000 ease-linear" />
    </svg>
  );
}
