'use client';
import { useState } from 'react';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { Shot, type StageArt } from './brand';
import { Icon } from './icon';
import { Lightbox, Photo } from './market-ui';
import type { Point } from './stage';
import { Skeleton } from './ui';

/** The photograph for a kind of part. Kinds without one get the store shelves, never another kind of part. */
const kinds: Record<string, StageArt> = { brakes: 'brake-assembly', filters: 'onboarding-parts', suspension: 'onboarding-parts' };
const frame = 'shot-edge relative isolate flex flex-col overflow-hidden rounded-hero bg-[#0a0d18] text-on-navy shadow-raised';

/** The top of a page about one thing (a request, an offer, a booking): its own photo, name, state and what matters first. */
export function Subject({ title, status, lead, facts = [], figure, photos = [], load, kind, group = '', art, actions, compact, children }: {
  title: string; status?: React.ReactNode; lead?: React.ReactNode; facts?: readonly (Point | false | null | '' | undefined)[]; figure?: { label: string; value: React.ReactNode };
  /** What people photographed. Without any, the picture for its kind of part. */ photos?: string[]; load?: (path: string) => Promise<string>; kind?: string; group?: string; art?: StageArt;
  actions?: React.ReactNode; /** For pages whose content below matters more. */ compact?: boolean; /** A strip along the bottom edge. */ children?: React.ReactNode;
}) {
  const { t, n } = useFormat();
  const [open, setOpen] = useState(false);
  const place = cn('w-full lg:absolute lg:inset-y-0 lg:end-0 lg:-z-10 lg:h-auto lg:w-[58%]', compact ? 'h-32 sm:h-48' : 'h-52 sm:h-72');
  const known = facts.filter((fact): fact is Point => Boolean(fact));
  return (
    <section className={cn(frame, compact ? 'lg:min-h-[216px]' : 'lg:min-h-[336px]')}>
      {photos.length > 0 ? (
        <div className={cn('stage-art overflow-hidden', place)}>
          <button type="button" aria-label={t('كبّر الصورة', 'Enlarge photo')} onClick={() => setOpen(true)} className="group size-full cursor-zoom-in focus-visible:outline-offset-[-6px]">
            <Photo path={photos[0]} load={load} kind={kind} className="settle size-full bg-[#141a2b]" />
            <span aria-hidden className="absolute end-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1.5 text-[13px] font-medium text-white backdrop-blur-md transition-colors group-hover:bg-black/70"><Icon name="image" size={15} />{photos.length > 1 ? n(photos.length) : t('كبّر', 'Enlarge')}</span>
          </button>
        </div>
      ) : <Shot art={art ?? kinds[group] ?? 'onboarding-stores'} className={place} />}
      <div className={cn('pointer-events-none flex flex-1 flex-col justify-center px-6 pb-7 pt-1 *:pointer-events-auto sm:px-9 lg:w-[56%] lg:px-11', compact ? 'lg:py-8' : 'lg:py-10')}>
        {status && <div className="mb-3 flex flex-wrap gap-2">{status}</div>}
        <h2 className={cn('text-[27px]', compact ? 'lg:text-[36px]' : 'lg:text-[clamp(2rem,2.9vw,2.75rem)]')}><bdi>{title}</bdi></h2>
        {lead && <p className="mt-2 max-w-[32rem] text-[15.5px] text-[#b9c0d4] lg:text-[17px]">{lead}</p>}
        {known.length > 0 && <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-[#d5daea]">{known.map(([icon, label]) => <li key={icon} className="flex items-center gap-2"><Icon name={icon} size={18} className="text-sky" /><bdi>{label}</bdi></li>)}</ul>}
        {figure && <div className="mt-6"><p className="text-[14px] text-[#b9c0d4]">{figure.label}</p><p className="mt-0.5 text-[34px] font-bold leading-tight lg:text-[42px]">{figure.value}</p></div>}
        {actions && <div className="mt-7 flex flex-wrap gap-3 max-sm:flex-col">{actions}</div>}
      </div>
      {children && <div className="border-t border-white/10 bg-[#0a0d18]/75 px-4 py-5 backdrop-blur-md sm:px-7 lg:px-9">{children}</div>}
      {open && <Lightbox paths={photos} alt={title} load={load} kind={kind} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Holds the shape of such a page while it loads, so nothing jumps when it arrives. */
export function SubjectLoading({ compact, bare }: { compact?: boolean; /** What follows loads by itself. */ bare?: boolean }) {
  const { t } = useFormat();
  return (
    <div role="status" aria-label={t('جاري التحميل', 'Loading')} className="space-y-6">
      <div className={cn(frame, 'justify-end gap-4 px-6 pb-8 sm:px-9 lg:justify-center lg:px-11 lg:pb-0', compact ? 'h-72 lg:h-[216px]' : 'h-[420px] lg:h-[336px]')}>
        {['h-6 w-28', 'h-9 w-3/5 lg:w-[30%]', 'h-5 w-2/5 lg:w-1/5'].map((size) => <span key={size} aria-hidden className={cn('night skeleton block rounded-small', size)} />)}
      </div>
      {!bare && <div className="grid gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]"><Skeleton className="h-72 rounded-card" /><Skeleton className="h-52 rounded-card" /></div>}
    </div>
  );
}
