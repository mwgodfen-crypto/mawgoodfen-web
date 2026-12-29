'use client';
import { cva, type VariantProps } from 'class-variance-authority';
import { LayoutGroup, animate, motion, useInView, useReducedMotionConfig } from 'motion/react';
import Link from '@/components/link';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { createContext, use, useEffect, useId, useRef, useState } from 'react';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { errorCode, errorText } from '@/lib/errors';
import { groupedMoney } from '@/lib/format';
import { Icon, type IconName, IconTile, type Tone, toneClass } from './icon';

const button = cva(
  'btn press relative inline-flex select-none items-center justify-center gap-2 rounded-control font-semibold disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'btn-fill text-white',
        tonal: 'btn-soft [--tint:var(--accent-soft)] text-primary',
        outline: 'border border-line-strong bg-surface text-text hover:border-control-line/60 hover:bg-sunken',
        whatsapp: 'btn-fill [--tint:var(--color-whatsapp)] text-white',
        ghost: 'btn-ghost text-primary hover:bg-accent-soft',
        danger: 'btn-soft [--tint:var(--danger-bg)] text-danger',
        navy: 'btn-lift bg-white text-navy hover:bg-on-navy',
      },
      size: { md: 'min-h-12 px-5 text-[15px] lg:min-h-11 lg:text-[14.5px]', lg: 'min-h-[54px] px-6 text-[15.5px] lg:min-h-12 lg:text-[15px]', sm: 'min-h-10 px-3.5 text-[13.5px]' },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);
/** The look of a button, for links that leave the website. */
export const buttonClass = button;
export type ButtonStyle = VariantProps<typeof button> & { icon?: IconName; end?: IconName; className?: string; children?: React.ReactNode };

export function Button({ variant, size, block, icon, end, busy, className, children, type = 'button', disabled, ...props }: ButtonStyle & { busy?: boolean } & React.ComponentProps<'button'>) {
  return (
    <button type={type} className={cn(button({ variant, size, block }), busy && !icon && 'btn-wait', className)} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {/* Without an icon to replace, the spinner takes the place of the words, so the button keeps its width. */}
      {busy ? <Spinner className={icon ? undefined : 'absolute inset-0 m-auto'} /> : icon && <Icon name={icon} size={18} />}
      {children}
      {end && <Icon name={end} size={18} className="lead-arrow" />}
    </button>
  );
}
export function ButtonLink({ variant, size, block, icon, end, className, children, ...props }: ButtonStyle & React.ComponentProps<typeof Link>) {
  return (
    <Link className={cn(button({ variant, size, block }), className)} {...props}>
      {icon && <Icon name={icon} size={18} />}
      {children}
      {end && <Icon name={end} size={18} className="lead-arrow" />}
    </Link>
  );
}
export function IconButton({ name, label, size = 20, badge, className, active, ...props }: { name: IconName; label: string; size?: number; badge?: number; active?: boolean } & React.ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} title={label} className={cn('relative grid size-11 flex-none place-items-center rounded-full text-text press [--press:.9] hover:bg-sunken disabled:opacity-40', active && 'bg-accent-soft text-primary', className)} {...props}>
      <Icon key={active ? 'on' : 'off'} name={name} size={size} className={active ? 'pop' : undefined} />
      <Badge value={badge} className="absolute end-0.5 top-0.5" />
    </button>
  );
}
export function IconLink({ name, label, badge, className, ...props }: { name: IconName; label: string; badge?: number } & React.ComponentProps<typeof Link>) {
  return (
    <Link aria-label={label} title={label} className={cn('relative grid size-11 flex-none place-items-center rounded-full text-text press [--press:.9] hover:bg-sunken', className)} {...props}>
      <Icon key={name === 'notification' ? badge : undefined} name={name} size={21} className={name === 'notification' && badge ? 'bell' : undefined} />
      <Badge value={badge} className="absolute end-0.5 top-0.5" />
    </Link>
  );
}
/** What a badge shows. A label that repeats the number uses this too, so both say the same. */
export const badgeText = (value: number) => (value > 99 ? '99+' : value);
export function Badge({ value, className }: { value?: number | undefined; className?: string }) {
  const f = useFormat();
  return value ? (
    <span key={value} className={cn('pop grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#D12A3A] px-1 text-[11px] font-bold leading-none text-white', className)}>{f.n(badgeText(value))}</span>
  ) : null;
}
export const Spinner = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn('size-[18px] flex-none animate-spin rounded-full border-2 border-current border-t-transparent', className)} />
);

export function Card({ className, as: Tag = 'div', ...props }: { as?: 'div' | 'section' | 'article' | 'li' | 'form' } & React.HTMLAttributes<HTMLElement>) {
  return <Tag className={cn('rounded-card border border-(--card-edge,var(--line)) bg-surface p-(--card-pad) shadow-soft', className)} {...(props as object)} />;
}
export function CardLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return <Link className={cn('block rounded-card border border-(--card-edge,var(--line)) bg-surface p-(--card-pad) shadow-soft lift', className)} {...props} />;
}
export function Section({ title, icon, hint, action, children, className, id }: { title: React.ReactNode; icon?: IconName; hint?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode; className?: string; id?: string }) {
  return (
    <Card as="section" id={id} className={cn('scroll-mt-24 space-y-4', className)}>
      <div className={cn('flex gap-3', hint ? 'items-start' : 'items-center')}>
        {icon && <IconTile name={icon} size={38} className="lg:hidden" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] lg:text-[18px]">{title}</h2>
          {hint && <p className="mt-0.5 text-[13.5px] text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}
/** A titled part of a page that is not a card itself. */
export function Block({ title, action, children, className, id }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={className}>
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3 [&>.btn-ghost]:-me-3.5"><h2 className="text-[19px] lg:text-[23px]">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
/** Opens a page: what it is for in one line. */
export function Lead({ icon, title, children }: { icon: IconName; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <IconTile name={icon} size={44} />
      <div className="min-w-0">
        <h2 className="text-lg">{title}</h2>
        {children && <p className="text-[14px] text-muted">{children}</p>}
      </div>
    </div>
  );
}

// Forms ---------------------------------------------------------------------------------------
type FieldInfo = { id: string; describedBy: string | undefined; invalid: boolean };
const FieldContext = createContext<FieldInfo | null>(null);
export function Field({ label, hint, error, optional, children, className, action }: { label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; optional?: boolean; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  const f = useFormat();
  const id = useId();
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13.5px] font-semibold">
          {label}
          {optional && <span className="font-normal text-muted"> ({f.t('اختياري', 'optional')})</span>}
        </label>
        {action}
      </div>
      <FieldContext value={{ id, describedBy: error || hint ? `${id}-note` : undefined, invalid: Boolean(error) }}>{children}</FieldContext>
      {(error || hint) && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cn('text-[13px]', error ? 'font-medium text-error' : 'text-muted')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
const control = 'w-full rounded-control border border-control-line/50 bg-surface px-4 text-[15px] text-text placeholder:text-muted/80 transition-[border-color,box-shadow] hover:border-control-line focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20 aria-invalid:border-error disabled:bg-sunken disabled:text-muted';
const useField = (): { id?: string; 'aria-describedby'?: string | undefined; 'aria-invalid'?: true | undefined } => {
  const field = use(FieldContext);
  return field ? { id: field.id, 'aria-describedby': field.describedBy, 'aria-invalid': field.invalid || undefined } : {};
};
/** For controls that are not one of the inputs below but should be tied to the field's label and note. */
Field.Slot = function Slot({ children }: { children: (props: ReturnType<typeof useField>) => React.ReactNode }) {
  return children(useField());
};
/** The larger fields of the sign-in forms. */
const big = 'h-14 rounded-[16px] text-[16.5px] font-medium placeholder:font-normal lg:h-14';
export function Input({ className, icon, start, end, large, ...props }: { icon?: IconName; /** In place of the icon, with room made for it by className. */ start?: React.ReactNode; end?: React.ReactNode; large?: boolean } & React.ComponentProps<'input'>) {
  const input = <input {...useField()} className={cn(control, 'h-[50px] lg:h-11', icon && 'ps-11', large && big, large && icon && 'ps-12', className)} {...props} />;
  // Emails, numbers and passwords read from the left in Arabic too, so what stands around them does as well.
  return icon || start || end ? (
    <span dir={props.dir === 'ltr' ? 'ltr' : undefined} className="relative block focus-within:[&>.fen-icon]:text-primary">
      {start}
      {icon && <Icon name={icon} size={large ? 20 : 18} className="pointer-events-none absolute inset-y-0 start-4 my-auto text-muted transition-colors" />}
      {input}
      {end}
    </span>
  ) : input;
}
/** Drawn at the end of a field once what is in it can be used. */
export function Tick({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden data-on={on} className={cn('tick pointer-events-none absolute inset-y-0 end-4 my-auto grid size-6 place-items-center rounded-full bg-success-bg text-success', className)}>
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d="m5 12.5 4.6 4.6L19 7.6" /></svg>
    </span>
  );
}
export function PasswordInput(props: { icon?: IconName; large?: boolean } & React.ComponentProps<'input'>) {
  const f = useFormat();
  const [shown, setShown] = useState(false);
  const [capitals, setCapitals] = useState(false);
  const keys = (e: React.KeyboardEvent) => setCapitals(e.getModifierState('CapsLock'));
  return (
    <span className="block" onKeyDown={keys} onKeyUp={keys} onBlur={() => setCapitals(false)}>
      <Input {...props} type={shown ? 'text' : 'password'} dir="ltr" className={cn('pe-13', props.large && !shown && props.value && 'tracking-[.12em]')}
        end={<IconButton name={shown ? 'visibilityOff' : 'visibility'} label={shown ? f.t('إخفاء كلمة السر', 'Hide password') : f.t('إظهار كلمة السر', 'Show password')} onClick={() => setShown(!shown)} className="absolute inset-y-0 end-1 my-auto text-muted" />} />
      <span role="status" className="block">{capitals && <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-warning"><Icon name="warning" size={15} />{f.t('زرار Caps Lock شغال.', 'Caps Lock is on.')}</span>}</span>
    </span>
  );
}
export const Textarea = ({ className, ...props }: React.ComponentProps<'textarea'>) => (
  <textarea rows={4} {...useField()} className={cn(control, 'min-h-24 py-3 leading-relaxed', className)} {...props} />
);
/** The arrow of every field that opens a list. */
export const Caret = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn('caret-tile grid size-8 flex-none place-items-center rounded-[9px] bg-sunken text-muted', className)}><Icon name="expandMore" size={13} /></span>
);
/** A real select, so forms, labels and the keyboard work as usual. Its list is drawn by "pick" in globals.css;
    browsers that cannot do that show their own. */
export function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <span className="relative block">
      <select {...useField()} className={cn(control, 'pick h-[50px] cursor-pointer appearance-none truncate pe-12 font-medium lg:h-11', className)} {...props}>{children}</select>
      <Caret className="pointer-events-none absolute inset-y-0 end-2 my-auto" />
    </span>
  );
}
export function Toggle({ label, hint, checked, onChange, disabled, icon, id }: { label: React.ReactNode; hint?: React.ReactNode; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; icon?: IconName; id?: string }) {
  const own = useId();
  return (
    <div className="flex min-h-12 items-center gap-3" id={id}>
      {icon && <IconTile name={icon} size={34} />}
      <label htmlFor={own} className="min-w-0 flex-1 py-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </label>
      <SwitchPrimitive.Root id={own} checked={checked} onCheckedChange={onChange} disabled={disabled} className="relative h-[30px] w-[50px] flex-none rounded-full bg-control-line/50 transition-colors data-[state=checked]:bg-accent-fill disabled:opacity-50">
        <SwitchPrimitive.Thumb className="block size-[26px] translate-x-[2px] rounded-full bg-white shadow thumb data-[state=checked]:translate-x-[22px] rtl:-translate-x-[2px] rtl:data-[state=checked]:-translate-x-[22px]" />
      </SwitchPrimitive.Root>
    </div>
  );
}
export function Chip({ selected, icon, onRemove, className, children, ...props }: { selected?: boolean; icon?: IconName; onRemove?: () => void } & React.ComponentProps<'button'>) {
  return (
    <button type="button" aria-pressed={selected} className={cn('inline-flex min-h-10 flex-none items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium press [--press:.95] disabled:opacity-50', selected ? 'border-text bg-text text-surface' : 'border-line-strong bg-surface text-text hover:bg-sunken', className)} {...props}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}
export function Choices<T extends string | number>({ value, options, onChange, label, disabled, className }: { value: T | null; options: readonly (readonly [T, React.ReactNode, IconName?])[]; onChange: (value: T) => void; label: string; disabled?: boolean; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map(([key, text, icon]) => (
        <Chip key={key} role="radio" aria-checked={value === key} aria-pressed={undefined} selected={value === key} icon={icon} disabled={disabled} onClick={() => onChange(key)}>{text}</Chip>
      ))}
    </div>
  );
}
export function Segmented<T extends string>({ value, options, onChange, label, className, quiet }: { value: T; options: readonly (readonly [T, React.ReactNode, number?])[]; onChange: (value: T) => void; label: string; className?: string; /** Inside a form, where the button that sends it comes first. */ quiet?: boolean }) {
  const own = useId();
  return (
    <LayoutGroup id={own}><div role="tablist" aria-label={label} className={cn('no-bar flex gap-1 overflow-x-auto rounded-[15px] p-1', quiet ? 'bg-sunken' : 'bg-surface shadow-soft', className)}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const direction = getComputedStyle(event.currentTarget).direction === 'rtl' ? -step : step;
        const index = options.findIndex(([key]) => key === value);
        const next = options[(index + direction + options.length) % options.length]!;
        onChange(next[0]);
        (event.currentTarget.children[options.indexOf(next)] as HTMLElement).focus();
      }}>
      {options.map(([key, text, count]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} tabIndex={value === key ? 0 : -1} onClick={() => onChange(key)}
          className={cn('relative isolate flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-3.5 text-[13.5px] font-semibold press', value !== key ? 'text-muted hover:text-text' : quiet ? 'text-text' : 'text-surface')}>
          {value === key && <motion.span layoutId="thumb" aria-hidden className={cn('absolute inset-0 -z-10 rounded-[11px]', quiet ? 'bg-surface dark:bg-line-strong shadow-[0_1px_2px_rgb(14_18_34/.12),0_4px_12px_-4px_rgb(14_18_34/.18)]' : 'bg-text')} />}
          {text}
          <Badge value={count} />
        </button>
      ))}
    </div></LayoutGroup>
  );
}

// Feedback ------------------------------------------------------------------------------------
export function Pill({ tone = 'neutral', icon, children, className }: { tone?: Tone; icon?: IconName; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold leading-tight', toneClass[tone], className)}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}
const statusTones: Record<string, Tone> = {
  searching: 'info', pending: 'info', active: 'brand', reserved: 'brand', offers_received: 'success', selected: 'success', completed: 'success',
  expired: 'warning', withdrawn: 'warning', cancelled: 'danger', declined: 'danger', rejected: 'danger',
};
const toneIcons: Record<Tone, IconName> = { success: 'checkCircleFill', danger: 'cancel', warning: 'schedule', info: 'radar', brand: 'offer', neutral: 'editNote' };
/** The colour and icon a booking status is shown with. */
export const bookingTone = (status: string): [Tone, IconName] => { const tone = statusTones[status] ?? 'neutral'; return [tone, toneIcons[tone]]; };
export function StatusPill({ status }: { status: string }) {
  const f = useFormat();
  const tone = statusTones[status] ?? 'neutral';
  return <Pill tone={tone} icon={toneIcons[tone]}>{f.status(status)}</Pill>;
}
export function Notice({ tone = 'info', icon, title, children, action, className }: { tone?: Tone; icon?: IconName; title?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className={cn('flex flex-wrap items-start gap-3 rounded-control p-3.5 text-[14px]', toneClass[tone], className)}>
      <Icon name={icon ?? (tone === 'success' ? 'checkCircle' : tone === 'warning' || tone === 'danger' ? 'warning' : 'info')} size={19} className="mt-0.5" />
      <div className="min-w-0 flex-1 basis-48">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-text">{children}</div>}
      </div>
      {action}
    </div>
  );
}
/** The parts an empty page shows, by the icon it was given. */
const emptyParts: Partial<Record<IconName, 'parts-hero' | 'automotive'>> = { box: 'parts-hero', offer: 'automotive', event: 'automotive', notification: 'parts-hero', radar: 'automotive', car: 'automotive', support: 'parts-hero', bag: 'automotive', star: 'parts-hero', inbox: 'automotive' };
/** Nothing here yet: what will be, and the way to it. "plain" is for dialogs and other small places. */
export function Empty({ icon = 'inbox', title, children, action, plain }: { icon?: IconName; title: string; children?: React.ReactNode; action?: React.ReactNode; plain?: boolean }) {
  const parts = plain ? undefined : emptyParts[icon];
  if (parts) {
    return (
      <div className="enter @container h-full">
        <div className="drift-box flex h-full flex-col items-center overflow-hidden rounded-card bg-surface px-6 pb-9 pt-7 text-center shadow-soft @3xl:min-h-[330px] @3xl:flex-row-reverse @3xl:justify-between @3xl:gap-8 @3xl:px-14 @3xl:py-8 @3xl:text-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed local artwork */}
          <img src={`/illustrations/${parts}.webp`} alt="" className="part-in h-44 w-auto flex-none object-contain drop-shadow-[0_26px_26px_rgb(14_18_34/.28)] rtl:-scale-x-100 @3xl:h-64" />
          <div className="mt-6 @3xl:mt-0">
            <h2 className="max-w-lg text-[21px] @3xl:text-[32px]">{title}</h2>
            {children && <p className="mt-2 max-w-md text-[15px] text-muted @3xl:text-[16.5px]">{children}</p>}
            {action && <div className="mt-6 flex flex-wrap justify-center gap-2.5 @3xl:justify-start">{action}</div>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={cn('enter flex flex-col items-center gap-3 px-4 py-12 text-center', !plain && 'lg:rounded-card lg:bg-surface lg:py-16 lg:shadow-soft')}>
      <span className="pop"><IconTile name={icon} size={56} /></span>
      <h2 className="max-w-md text-lg">{title}</h2>
      {children && <p className="max-w-md text-[14.5px] text-muted">{children}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  const f = useFormat();
  const code = errorCode(error);
  return (
    <div role="alert" className="enter flex flex-col items-center gap-4 px-4 py-12 text-center lg:rounded-card lg:bg-surface lg:py-20 lg:shadow-soft">
      <IconTile name={code === 'NETWORK' ? 'offline' : 'error'} tone="danger" size={56} />
      <p className="max-w-lg text-[17px] font-semibold lg:text-[21px]">{errorText(f, error)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {code === 'PROFILE_REQUIRED' && <ButtonLink href="/account/profile" icon="person" size="sm">{f.t('كمّل بياناتك', 'Add your details')}</ButtonLink>}
        {retry && <Button variant="outline" size="sm" icon="refresh" onClick={retry}>{f.t('حاول تاني', 'Try again')}</Button>}
      </div>
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('skeleton rounded-control', className)} />;
export function Loading({ rows = 3, grid }: { rows?: number; grid?: boolean }) {
  const f = useFormat();
  return (
    <div role="status" className={grid ? 'grid grid-cols-2 gap-(--gap) md:grid-cols-3 xl:grid-cols-4' : 'space-y-3'}>
      <span className="sr-only">{f.t('بنحمّل', 'Loading')}</span>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={grid ? 'aspect-[4/5] rounded-card' : 'h-28 rounded-card'} />)}
    </div>
  );
}
/** Shows the loading, failure or ready state of a query. */
export function Query<T>({ query, children, loading }: { query: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => unknown }; children: (data: T) => React.ReactNode; loading?: React.ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Failure error={query.error} retry={() => void query.refetch()} />;
  return loading ?? <Loading />;
}

/** A whole number that counts up to its value when it first shows and moves to every new value. */
export function Count({ value, className }: { value: number; className?: string }) {
  const f = useFormat();
  const box = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const still = useReducedMotionConfig();
  const near = useInView(box, { once: true });
  useEffect(() => {
    const write = (now: number) => { shown.current = now; if (box.current) box.current.textContent = String(f.n(Math.round(now))); };
    if (still) return write(value);
    if (!near) return;
    const run = animate(shown.current, value, { duration: 0.7, ease: [0.2, 0.8, 0.2, 1], onUpdate: write });
    return () => run.stop();
  }, [value, still, near, f]);
  return <span className={className}><span ref={box} aria-hidden>{f.n(value)}</span><span className="sr-only">{f.n(value)}</span></span>;
}

// Content -------------------------------------------------------------------------------------
export function Money({ value, className }: { value: number | null; className?: string }) {
  const f = useFormat();
  if (value === null) return <span className={className}>—</span>;
  const [whole, part] = groupedMoney(value).split('.');
  return (
    <span className={cn('whitespace-nowrap font-bold', className)}>
      <span className="ltr-text">{f.n(whole!)}{part && <span className="text-[.62em]">{f.n(`.${part}`)}</span>}</span>
      <span className="text-[.7em] font-semibold"> {f.t('ج.م', 'EGP')}</span>
    </span>
  );
}
/** Names and values: a list where there is little room, short columns where there is more. */
export function Facts({ rows, className }: { rows: (readonly [React.ReactNode, React.ReactNode] | null | false | undefined | '')[]; className?: string }) {
  return (
    <div className={cn('@container', className)}>
      <dl className="grid divide-y divide-line @lg:grid-cols-2 @lg:gap-x-8 @lg:gap-y-5 @lg:divide-y-0 @2xl:grid-cols-3">
        {rows.map((row, i) => row && row[1] !== '' && row[1] !== null && (
          <div key={i} className="flex min-w-0 items-baseline justify-between gap-3 py-2.5 text-[14px] @lg:block @lg:py-0">
            <dt className="flex-none text-muted @lg:text-[13px]">{row[0]}</dt>
            <dd className="min-w-0 text-end font-medium @lg:mt-0.5 @lg:text-start @lg:text-[15px]">{row[1]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
export function RowLink({ icon, title, subtitle, href, onClick, trailing, danger }: { icon?: IconName; title: React.ReactNode; subtitle?: React.ReactNode; href?: string; onClick?: () => void; trailing?: React.ReactNode; danger?: boolean }) {
  const body = (
    <>
      {icon && <IconTile name={icon} size={36} tone={danger ? 'danger' : undefined} className={cn('lg:size-6! lg:bg-transparent!', !danger && 'lg:text-muted!')} />}
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[15px] font-medium lg:text-[14.5px]', danger && 'text-danger')}>{title}</span>
        {subtitle && <span className="block text-[13px] text-muted">{subtitle}</span>}
      </span>
      {trailing}
      <Icon name="chevronForward" size={15} className="lead-arrow text-muted" />
    </>
  );
  const style = 'flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-start transition-colors hover:bg-sunken lg:min-h-12 lg:px-5 lg:py-2';
  return href ? <Link href={href} className={style}>{body}</Link> : <button type="button" onClick={onClick} className={style}>{body}</button>;
}
export function Group({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <h2 className="mb-2 px-1 text-[14px] text-muted">{title}</h2>}
      <div className="divide-y divide-line overflow-hidden rounded-card border border-(--card-edge,var(--line)) bg-surface shadow-soft">{children}</div>
    </section>
  );
}
