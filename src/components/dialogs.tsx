'use client';
import { Dialog as Primitive } from 'radix-ui';
import { useState, useSyncExternalStore } from 'react';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { errorText } from '@/lib/errors';
import type { IconName, Tone } from './icon';
import { IconTile } from './icon';
import { asciiDigits } from '@/lib/format';
import { CodeInput } from './code-input';
import { emailCodeLength } from '@/lib/validate';
import { EmailInput, PhoneInput } from './fields';
import { Button, Field, IconButton, Input, PasswordInput, Textarea } from './ui';

/** Lets the list of a select inside a dialog scroll, which the dialog would stop, and gives it the first Escape. */
const letListsWork = (box: HTMLElement | null) => {
  if (!box) return;
  const inList = (event: Event) => (event.target as Element).closest('select');
  const scroll = (event: Event) => { if (inList(event)) event.stopPropagation(); };
  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && CSS.supports('selector(:open)') && inList(event)?.matches(':open')) event.stopPropagation(); };
  box.addEventListener('wheel', scroll, { passive: true });
  box.addEventListener('touchmove', scroll, { passive: true });
  window.addEventListener('keydown', escape, true);
  return () => {
    box.removeEventListener('wheel', scroll);
    box.removeEventListener('touchmove', scroll);
    window.removeEventListener('keydown', escape, true);
  };
};

export function Dialog({ open, onClose, title, description, icon, tone, children, footer, wide, busy }: {
  open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; icon?: IconName; tone?: Tone; children?: React.ReactNode; footer?: React.ReactNode; wide?: boolean; busy?: boolean;
}) {
  const f = useFormat();
  return (
    <Primitive.Root open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fade fixed inset-0 z-50 bg-midnight/50 backdrop-blur-[2px]" />
        <Primitive.Content ref={letListsWork} aria-describedby={description ? undefined : ''} className={cn('sheet-in fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-sheet border border-line bg-surface shadow-raised focus:outline-none sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:rounded-sheet', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
          <div className="flex items-start gap-3 p-5 pb-3">
            {icon && <IconTile name={icon} tone={tone} size={42} />}
            <div className="min-w-0 flex-1 pt-1">
              <Primitive.Title className="text-[18px] font-bold">{title}</Primitive.Title>
              {description && <Primitive.Description asChild><div className="mt-1 text-[14.5px] text-muted">{description}</div></Primitive.Description>}
            </div>
            <IconButton name="close" size={16} label={f.t('إغلاق', 'Close')} disabled={busy} onClick={onClose} className="-me-2 -mt-1" />
          </div>
          {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2">{children}</div>}
          {footer && <div className="flex flex-wrap justify-end gap-2 p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

type Ask = {
  title: string; message?: React.ReactNode; confirm: string; cancel?: string; icon?: IconName; danger?: boolean;
  /** Asks for a text and returns it. */
  input?: {
    label: string; value?: string; min?: number; max?: number; error?: string; hint?: string;
    /** One line of this kind. Without it the field is a text box. */
    kind?: 'text' | 'email' | 'tel' | 'password' | 'code' | 'number';
    /** Returns what is wrong with the text, if anything. */
    check?: (value: string) => string | undefined;
  };
  /** Runs while the dialog stays open, so a failure can be read and tried again. */
  run?: (text: string) => Promise<unknown>;
};
type Pending = Ask & { id: number; resolve: (value: string | null) => void };
let pending: Pending | null = null;
let serial = 0;
const listeners = new Set<() => void>();
const publish = (next: Pending | null) => {
  pending = next;
  listeners.forEach((listener) => listener());
};
/** Resolves to the text (or an empty string) when confirmed, and to null when the person backs out. */
export const ask = (options: Ask) =>
  new Promise<string | null>((resolve) => {
    pending?.resolve(null);
    publish({ ...options, id: ++serial, resolve });
  });
export const confirm = async (options: Omit<Ask, 'input'>) => (await ask(options)) !== null;

/** Long enough for the answer to a code to be read before the next thing opens. */
const seen = () => new Promise((done) => setTimeout(done, 1200));

export function DialogHost() {
  const item = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => pending, () => null);
  return item && <AskDialog key={item.id} item={item} />;
}
function AskDialog({ item }: { item: Pending }) {
  const f = useFormat();
  const [text, setText] = useState(item.input?.value ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [passed, setPassed] = useState(false);
  const finish = (value: string | null) => {
    item.resolve(value);
    if (pending?.id === item.id) publish(null);
  };
  const submit = async (given = text) => {
    const kind = item.input?.kind;
    const value = kind === 'password' ? given : kind === 'number' ? asciiDigits(given).trim() : given.trim();
    if (item.input && value.length < (item.input.min ?? 0)) return setError(item.input.error ?? f.t('اكتب تفاصيل أكتر.', 'Add a little more detail.'));
    const problem = item.input?.check?.(value);
    if (problem) return setError(problem);
    if (item.run) {
      setBusy(true);
      setError('');
      try {
        await item.run(value);
        if (kind === 'code') { setPassed(true); await seen(); }
      } catch (failure) {
        setBusy(false);
        return setError(errorText(f, failure));
      }
    }
    finish(value);
  };
  return (
    <Dialog open busy={busy} onClose={() => finish(null)} title={item.title} description={item.message} icon={item.icon ?? 'help'} tone={item.danger ? 'danger' : undefined}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={() => finish(null)}>{item.cancel ?? f.t('إلغاء', 'Cancel')}</Button>
          <Button variant={item.danger ? 'danger' : 'primary'} busy={busy} onClick={() => void submit()}>{item.confirm}</Button>
        </>
      }>
      {item.input?.kind === 'code' ? (
        <CodeInput length={emailCodeLength} label={item.input.label} value={text} status={passed ? 'passed' : busy ? 'checking' : error ? 'wrong' : 'idle'} message={passed ? f.t('تمام، الكود صح.', 'That is the right code.') : error || undefined} disabled={busy} onChange={(value) => { setText(value); setError(''); }} onComplete={(value) => void submit(value)} />
      ) : item.input ? (
        <Field label={item.input.label} error={error} hint={item.input.hint}>
          {item.input.kind ? <LineInput kind={item.input.kind} max={item.input.max} value={text} onChange={setText} onEnter={() => void submit()} />
            : <Textarea autoFocus value={text} maxLength={item.input.max ?? 500} onChange={(e) => setText(e.target.value)} />}
        </Field>
      ) : error ? <p role="alert" className="text-[14px] font-medium text-error">{error}</p> : null}
    </Dialog>
  );
}
function LineInput({ kind, max, value, onChange, onEnter }: { kind: 'text' | 'email' | 'tel' | 'password' | 'number'; max: number | undefined; value: string; onChange: (value: string) => void; onEnter: () => void }) {
  const shared = {
    autoFocus: true, value, maxLength: max ?? 254,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter(); } },
  };
  if (kind === 'password') return <PasswordInput {...shared} autoComplete="new-password" />;
  if (kind === 'tel') return <PhoneInput {...shared} onChange={onChange} />;
  if (kind === 'email') return <EmailInput {...shared} onChange={onChange} />;
  return <Input {...shared} type={kind === 'number' ? 'text' : kind} dir={kind === 'text' ? 'auto' : 'ltr'} inputMode={kind === 'number' ? 'decimal' : undefined} autoComplete={kind === 'text' ? 'name' : kind === 'number' ? 'off' : kind} />;
}
/** The reason sent with a report: at least five characters, as in the app. */
export const useReport = () => {
  const f = useFormat();
  return (send: (reason: string) => Promise<unknown>) =>
    ask({
      title: f.t('سبب البلاغ', 'Reason for report'), icon: 'flag', confirm: f.t('ابعت البلاغ', 'Send report'),
      input: { label: f.t('إيه المشكلة؟', 'What is wrong?'), min: 5, max: 500, error: f.t('اكتب 5 حروف على الأقل.', 'Enter at least 5 characters.') },
      run: send,
    });
};
