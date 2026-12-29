'use client';
import { motion } from 'motion/react';
import { useFormat } from '@/app/providers';
import Link from '@/components/link';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';
import { Badge } from './ui';

export type Tab = { href: string; label: string; icon: IconName; active?: IconName; badge?: number; here: boolean };

/** The top edge of the middle piece: it dips under the round button, a few pixels away from it. */
const dip = 'M0 .5C8 .5 12 3 14.2 10 18.5 26 31 38 48 38S77.5 26 81.8 10C84 3 88 .5 96 .5';

/**
 * The menu of phones and tablets: dark in both themes, like the sidebar of wide screens. The way to a new request sits in
 * a dip in the middle. A light shines down on the page a person is on, and slides over when they go to another.
 */
export function TabBar({ tabs, hidden }: { tabs: [Tab, Tab, Tab, Tab]; hidden?: boolean }) {
  const { t } = useFormat();
  const link = (tab: Tab) => (
    <Link key={tab.href} href={tab.href} aria-current={tab.here ? 'page' : undefined}
      className={cn('press relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] pt-1 text-[11px] font-semibold leading-tight [--press:.92] max-[359px]:text-[10px]', tab.here ? 'text-white' : 'text-muted')}>
      {tab.here && <motion.span layoutId="tab" aria-hidden className="beam" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
      <span className="relative">
        <Icon name={tab.here && tab.active ? tab.active : tab.icon} size={23} />
        <Badge value={tab.badge} className="absolute -top-1.5 start-[calc(50%+3px)] ring-2 ring-[var(--bar)]" />
      </span>
      <span className="relative">{tab.label}</span>
    </Link>
  );
  return (
    <nav aria-label={t('التنقل السريع', 'Quick navigation')} className={cn('tabs night fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-30 mx-auto h-16 max-w-md lg:hidden', hidden && 'hidden')}>
      <div aria-hidden className="tab-shape absolute inset-0 flex">
        <span className="flex-1 rounded-s-[24px] border border-e-0" />
        <svg viewBox="0 0 96 64" width="96" height="64" className="-mx-px flex-none overflow-visible">
          <path d={`${dip}V64H0Z`} fill="var(--bar)" stroke="var(--bar)" /><path d={`${dip}M0 63.5H96`} fill="none" stroke="var(--bar-line)" />
        </svg>
        <span className="flex-1 rounded-e-[24px] border border-s-0" />
      </div>
      <div className="relative grid h-full grid-cols-[1fr_1fr_94px_1fr_1fr] px-1">
        {link(tabs[0])}
        {link(tabs[1])}
        <Link key="new" href="/new-request" aria-label={t('اطلب قطعة', 'Request a part')} className="press new-part relative z-10 -mt-[22px] grid size-[52px] place-items-center self-start justify-self-center rounded-full text-white [--press:.9]"><Icon name="add" size={25} /></Link>
        {link(tabs[2])}
        {link(tabs[3])}
      </div>
    </nav>
  );
}
