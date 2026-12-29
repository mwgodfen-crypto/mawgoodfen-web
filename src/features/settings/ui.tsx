'use client';
import Link from '@/components/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useFormat } from '@/app/providers';
import { PartThumb } from '@/components/brand';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Page } from '@/components/shell';
import { Card, IconButton, Pill, Select, Toggle } from '@/components/ui';
import { cn } from '@/lib/cn';
import { destinations } from './list';

/** A settings page: the list of sections stays beside it on wide screens. */
export function SettingsPage({ title, back = '/settings', children, actions }: { title: string; back?: string; children: React.ReactNode; actions?: React.ReactNode }) {
  const { t } = useFormat();
  const path = usePathname();
  const about = destinations.find((d) => d.path === path);
  return (
    <Page title={title} back={back} actions={actions} lead={about && t(about.arSummary, about.enSummary)}>
      <div className="grid items-start gap-8 lg:grid-cols-[260px_minmax(0,1fr)] xl:gap-10">
        <nav aria-label={t('أقسام الإعدادات', 'Settings sections')} className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-card bg-surface p-2.5 shadow-soft lg:block">
          <ul className="space-y-0.5">
            {destinations.map((d) => (
              <li key={d.path}><Link href={d.path} aria-current={path === d.path ? 'page' : undefined} className={cn('flex min-h-11 items-center gap-3 rounded-control px-3 text-[14.5px] font-medium transition-colors', path === d.path ? 'bg-sunken font-semibold text-text' : 'text-muted hover:bg-sunken/60 hover:text-text')}><Icon name={d.icon} size={18} />{t(d.ar, d.en)}</Link></li>
            ))}
          </ul>
        </nav>
        {/* Two columns once there is room; short sections stay whole. */}
        <div className="min-w-0 space-y-6 2xl:columns-2 2xl:gap-6 2xl:space-y-0 2xl:*:mb-6 2xl:*:break-inside-avoid">{children}</div>
      </div>
    </Page>
  );
}

/** Scrolls to a control opened from the settings search and marks it. */
function Anchor({ id, children }: { id: string | undefined; children: React.ReactNode }) {
  const selected = useSearchParams().get('setting') === id && id !== undefined;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (selected) box.current?.scrollIntoView({ block: 'center' }); }, [selected]);
  return <div ref={box} data-setting={id} data-selected={selected || undefined} className={cn(selected && 'bg-accent-soft ring-2 ring-inset ring-primary/40')}>{children}</div>;
}

type RowProps = { id?: string; icon: IconName; title: React.ReactNode; subtitle?: React.ReactNode; danger?: boolean };
/** One setting. With a link or an action the whole row is pressable; "trailing" stays beside it as its own control. */
export function Setting({ id, icon, title, subtitle, danger, href, onClick, disabled, trailing, external }: RowProps & { href?: string | undefined; onClick?: (() => void) | undefined; disabled?: boolean; trailing?: React.ReactNode; external?: boolean }) {
  const body = (
    <>
      <IconTile name={icon} size={36} tone={danger ? 'danger' : undefined} />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[15px] font-medium', danger && 'text-danger')}>{title}</span>
        {subtitle && <span className="block whitespace-pre-line text-[13.5px] text-muted [overflow-wrap:anywhere]">{subtitle}</span>}
      </span>
      {(href || onClick) && !trailing && <Icon name={external ? 'community' : 'chevronForward'} size={15} className="text-muted" />}
    </>
  );
  const style = 'flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-start lg:min-h-[68px] lg:px-5';
  const press = `${style} transition-colors enabled:hover:bg-sunken disabled:opacity-55`;
  return (
    <Anchor id={id}>
      <div className="flex items-center">
        {href ? external ? <a href={href} target="_blank" rel="noreferrer" className={`${style} hover:bg-sunken`}>{body}</a> : <Link href={href} className={`${style} transition-colors hover:bg-sunken`}>{body}</Link>
          : onClick ? <button type="button" disabled={disabled} onClick={onClick} className={press}>{body}</button>
          : <div className={style}>{body}</div>}
        {trailing && <div className="flex-none pe-2">{trailing}</div>}
      </div>
    </Anchor>
  );
}
export const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => <IconButton name="close" size={15} label={label} onClick={onClick} className="text-muted" />;
export function Switch({ id, icon, title, subtitle, value, onChange, disabled }: RowProps & { value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <Anchor id={id}><div className="px-4 py-1"><Toggle icon={icon} label={title} hint={subtitle} checked={value} disabled={disabled} onChange={onChange} /></div></Anchor>;
}
/** A setting with a few choices, picked in place. */
export function Choice<T extends string>({ id, icon, title, subtitle, value, options, onChange }: RowProps & { title: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <Anchor id={id}>
      <div className="flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <IconTile name={icon} size={36} />
        <span className="min-w-0 flex-1 basis-32"><span className="block text-[15px] font-medium">{title}</span>{subtitle && <span className="block text-[13.5px] text-muted">{subtitle}</span>}</span>
        <span className="w-56 max-w-full max-sm:w-full"><Select aria-label={title} className="h-11" value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select></span>
      </div>
    </Anchor>
  );
}
export function Custom({ id, icon, title, subtitle, children }: RowProps & { children: React.ReactNode }) {
  return <Anchor id={id}><div className="px-4 py-3"><div className="flex items-center gap-3"><IconTile name={icon} size={36} /><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{title}</span>{subtitle && <span className="block text-[13.5px] text-muted">{subtitle}</span>}</span></div><div className="mt-3">{children}</div></div></Anchor>;
}
/** An answer or a detail that opens in place. */
export function Disclosure({ icon, title, children }: { icon?: IconName; title: string; children: React.ReactNode }) {
  return (
    <details className="group px-4 py-1"><summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">{icon && <IconTile name={icon} size={36} />}<span className="flex-1">{title}</span><Icon name="expandMore" size={16} className="text-muted transition-transform group-open:rotate-180" /></summary><div className="pb-4 text-[14.5px] text-muted">{children}</div></details>
  );
}
/** Shows what the choices below do to an ordinary card. Nothing in it can be pressed. */
export function Preview() {
  const { t } = useFormat();
  return (
    <section aria-label={t('معاينة مباشرة', 'Live preview')} className="rounded-hero bg-sunken p-5 sm:p-8">
      <Card className="mx-auto flex max-w-xl items-center gap-4 shadow-raised sm:gap-5">
        <PartThumb group="brakes" size={88}>{null}</PartThumb>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] text-muted">{t('معاينة مباشرة', 'Live preview')}</p>
          <p className="text-[19px] font-bold">{t('كده هتشوف الموقع', 'This is how the site will look')}</p>
          <div aria-hidden className="mt-2.5 flex flex-wrap gap-2"><span className="rounded-full bg-accent-fill px-3.5 py-1 text-[13.5px] font-semibold text-white">{t('زرار', 'Button')}</span><Pill tone="success" icon="checkCircle">{t('متاح', 'Available')}</Pill></div>
        </div>
      </Card>
    </section>
  );
}
