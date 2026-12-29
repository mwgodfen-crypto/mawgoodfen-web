/* eslint-disable @next/next/no-img-element -- fixed local artwork */
import { createContext, use, useLayoutEffect } from 'react';
import { cn } from '@/lib/cn';
import { artSet, Shot, type StageArt } from './brand';
import { Icon, type IconName } from './icon';
import { Turbo } from './turbo';

export type Point = readonly [IconName, string];
/** A stage is a page's own big picture, so the page leaves out the one above it. */
export const StageContext = createContext<((shown: boolean) => void) | null>(null);

/** Fills a page that has nothing of its own to show yet: what the page is for, the way in, and what it brings. */
export function Stage({ art, title, text, note, points, actions, beside }: { art: StageArt | 'turbo'; title: string; text?: string; note?: React.ReactNode; points: readonly Point[]; actions: React.ReactNode; /** Shares its page with other content, so it is only as tall as it needs. */ beside?: boolean }) {
  const own = use(StageContext);
  useLayoutEffect(() => { if (beside) return; own?.(true); return () => own?.(false); }, [own, beside]);
  const place = cn('h-56 w-full sm:h-72 lg:absolute lg:inset-y-0 lg:end-0 lg:-z-10 lg:h-auto', beside ? 'lg:w-1/2' : 'lg:w-[62%]');
  return (
    <section className={cn('relative isolate flex flex-col overflow-hidden shot-edge rounded-hero bg-[#0a0d18] text-on-navy shadow-raised', beside ? 'lg:min-h-[440px]' : 'lg:min-h-[min(620px,calc(100dvh-14.5rem))]')}>
      {art === 'turbo' ? <div className={cn('stage-art relative overflow-hidden', place)}><Turbo className="max-lg:-bottom-16" /></div> : <Shot art={art} className={place} />}
      <div className={cn('flex flex-1 flex-col justify-center px-6 pb-7 pt-1 sm:px-9 lg:w-[52%] lg:py-12', beside ? 'lg:ps-10 lg:pe-0' : 'lg:px-14')}>
        <div className="step-rows">
          <h2 className="text-[26px] lg:text-[clamp(2rem,2.9vw,2.75rem)]">{title}</h2>
          {text && <p className="mt-3 max-w-[27rem] text-[15.5px] text-[#b9c0d4] lg:text-[17px]">{text}</p>}
          {note}
          <div className="mt-7 flex flex-wrap gap-3 max-sm:flex-col">{actions}</div>
        </div>
      </div>
      {points.length > 0 && <ul className={cn('grid gap-x-8 gap-y-3.5 border-t border-white/10 bg-[#0a0d18]/70 px-6 py-5 backdrop-blur-md sm:px-9 md:grid-cols-3 lg:py-6', !beside && 'lg:px-14')}>
        {points.map(([icon, label]) => <li key={label} className="flex items-center gap-3 text-[14.5px] font-medium"><Icon name={icon} size={20} className="text-sky" />{label}</li>)}
      </ul>}
    </section>
  );
}

/** Stands beside a form: why it is worth filling in. */
export function Side({ art, title, points }: { art: StageArt; title: string; points: readonly Point[] }) {
  return (
    <aside className="hidden overflow-hidden rounded-hero bg-[#0a0d18] text-on-navy shadow-raised xl:block">
      <div aria-hidden className="h-64 overflow-hidden [mask-image:linear-gradient(to_top,transparent,#000_45%)]"><img {...artSet(art)} sizes="30vw" alt="" className="settle size-full object-cover object-[50%_34%]" /></div>
      <div className="px-7 pb-8 pt-2"><h2 className="text-[22px]">{title}</h2>
        <ul className="mt-5 space-y-4">{points.map(([icon, label]) => <li key={label} className="flex items-center gap-3 text-[14.5px] font-medium"><Icon name={icon} size={20} className="text-sky" />{label}</li>)}</ul>
      </div>
    </aside>
  );
}

/** Things that really happen one after the other. */
export function Steps({ title, items, className }: { title: string; items: readonly Point[]; className?: string }) {
  return (
    <section className={cn('@container', className)}>
      <h2 className="mb-4 text-[16px]">{title}</h2>
      <ol className="grid gap-5 @2xl:grid-cols-3 @2xl:gap-6">
        {items.map(([icon, label], i) => (
          <li key={label} className="relative flex items-center gap-3.5 text-[14.5px] @2xl:flex-col @2xl:items-start">
            {i < items.length - 1 && <span aria-hidden className="draw absolute top-[21px] hidden h-px bg-line-strong @2xl:block @2xl:end-[-12px] @2xl:start-[56px]" style={{ animationDelay: `${0.25 + i * 0.3}s` }} />}
            <span aria-hidden className="pop grid size-[42px] flex-none place-items-center rounded-full border border-line-strong bg-surface text-primary" style={{ animationDelay: `${0.1 + i * 0.3}s` }}><Icon name={icon} size={19} /></span>
            <span className="max-w-[17rem] font-medium">{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
