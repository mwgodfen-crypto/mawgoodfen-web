'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGroup, motion } from 'motion/react';
import { Dialog as Primitive } from 'radix-ui';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, use, useEffect, useMemo, useRef, useState, ViewTransition } from 'react';
import { useConfig, useFormat, useProfile, useSession } from '@/app/providers';
import { needsGoogleDetails } from '@/lib/account';
import { cn } from '@/lib/cn';
import * as interaction from '@/lib/interaction';
import { myRequests } from '@/lib/market';
import { partGroups } from '@/lib/parts';
import { egyptNow } from '@/lib/format';
import { authPath, safeNext } from '@/lib/paths';
import { num, txt } from '@/lib/row';
import { configured, watch } from '@/lib/supabase';
import { AccountMenu } from './account-menu';
import { BrandMark, Shot, type StageArt } from './brand';
import { type Point, Stage, StageContext } from './stage';
import { Icon, type IconName, IconTile } from './icon';
import { useIconTaps } from './icon-tap';
import { ToTop, useArrivals, useScrolled, useWay } from './scroll';
import { type Tab, TabBar } from './tab-bar';
import { ScrollTurbo } from './turbo';
import { Badge, badgeText, Button, ButtonLink, IconButton, IconLink, Loading } from './ui';

type Item = { href: string; label: string; icon: IconName; active?: IconName; badge?: number; exact?: boolean };

function useBadges() {
  const { active } = useSession();
  const queries = useQueryClient();
  const user = active?.id;
  const options = { enabled: Boolean(user), staleTime: 30_000, refetchInterval: 90_000 };
  const chats = useQuery({ queryKey: ['badge', 'chats', user], queryFn: () => interaction.chats(0), ...options, select: (rows) => rows.reduce((sum, r) => sum + (num(r, 'unread') ?? 0), 0) });
  const offers = useQuery({ queryKey: ['badge', 'offers', user], queryFn: () => myRequests('active', 0), ...options, select: (rows) => rows.filter((r) => txt(r, 'status') === 'offers_received').length });
  const alerts = useQuery({ queryKey: ['badge', 'alerts', user], queryFn: interaction.unreadNotifications, ...options });
  useEffect(() => {
    if (!user) return;
    return watch([{ table: 'notifications', column: 'user_id', value: user }], () => {
      void queries.invalidateQueries({ queryKey: ['badge'] });
      void queries.invalidateQueries({ queryKey: ['notifications'] });
    });
  }, [user, queries]);
  return { chats: chats.data ?? 0, offers: offers.data ?? 0, alerts: alerts.data ?? 0 };
}

// Inner pages belong to a menu entry, so the menu always shows where you are.
const sections: [RegExp, string][] = [
  [/^\/(market\/(request|offer)|interaction\/request)\/.*/, '/requests'], [/^\/market\/product\/.*/, '/market/products'], [/^\/interaction\/chat\/.*/, '/messages'],
  [/^\/interaction\/reservation\/.*/, '/interaction/reservations'], [/^\/interaction\/notification-preferences$/, '/interaction/notifications'], [/^\/interaction\/support(\/.*)?$/, '/settings/help'],
  [/^\/account\/(profile|delete)$/, '/profile'], [/^\/settings\/(?!cars|help).*/, '/settings'], [/^(\/market\/store\/[^/]+)\/request\/.*/, '$1'], [/^(\/market\/store\/[^/]+)\/product\/.*/, '$1/products'],
];
const sectionOf = (path: string) => sections.reduce((now, [inner, entry]) => now.replace(inner, entry), path);
const isHere = (path: string, item: Item) => (item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`));
const storePath = /^\/(?:market|interaction)\/store\/([0-9a-f-]{36})(?:\/|$)/;

function NavList({ title, items, path, narrow, onNavigate }: { title?: string; items: Item[]; path: string; /** Icons only between 1024 and 1280 pixels, so the page keeps its room. */ narrow?: boolean; onNavigate?: () => void }) {
  return (
    <div>
      {title && <h2 className={cn('mb-1 mt-5 px-3 text-[12.5px] font-semibold text-muted', narrow && 'max-xl:mx-3 max-xl:my-3 max-xl:h-px max-xl:overflow-hidden max-xl:bg-line max-xl:text-transparent')}>{title}</h2>}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const here = isHere(path, item);
          return (
            <li key={item.href}>
              <Link href={item.href} onClick={onNavigate} aria-current={here ? 'page' : undefined} title={narrow ? item.label : undefined}
                className={cn('relative isolate flex min-h-11 items-center gap-3 rounded-control px-3 text-[14.5px] font-medium press [--press:.98] xl:min-h-10', here ? 'font-semibold text-primary' : 'text-text hover:bg-sunken', narrow && 'max-xl:justify-center')}>
                {here && <motion.span layoutId="here" aria-hidden className="absolute inset-0 -z-10 rounded-control bg-accent-soft" />}
                <Icon name={here && item.active ? item.active : item.icon} size={19} className={here ? undefined : 'text-muted'} />
                <span className={cn('min-w-0 flex-1 truncate', narrow && 'max-xl:sr-only')}>{item.label}</span>
                <Badge value={item.badge} className={narrow ? 'max-xl:absolute max-xl:end-1 max-xl:top-0.5' : undefined} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function useNavigation(badges: ReturnType<typeof useBadges>) {
  const { t } = useFormat();
  const { data: profile, isLoading } = useProfile();
  const path = usePathname();
  return useMemo(() => {
    const stores = profile?.stores ?? [];
    const here = storePath.exec(path)?.[1];
    // While the account loads, a store page already shows the store menu, so the sidebar doesn't switch under the pointer.
    const store = stores.find((s) => s.id === here) ?? (here && isLoading ? { id: here, name: '' } : null);
    const main: Item[] = [
      { href: '/home', label: t('الرئيسية', 'Home'), icon: 'home', active: 'homeFill' },
      { href: '/requests', label: t('طلباتي', 'Requests'), icon: 'box', active: 'boxFill', badge: badges.offers },
      { href: '/messages', label: t('الرسائل', 'Messages'), icon: 'chat', active: 'chatFill', badge: badges.chats },
      { href: '/profile', label: t('حسابي', 'Profile'), icon: 'person', active: 'personFill' },
    ];
    const discover: Item[] = [
      { href: '/market/products', label: t('قطع جاهزة في المحلات', 'Parts in nearby stores'), icon: 'store' },
      { href: '/market/radar', label: t('رادار القطع', 'Part Radar'), icon: 'radar' },
      { href: '/settings/cars', label: t('عربياتي', 'My cars'), icon: 'car' },
    ];
    const bookings: Item = { href: '/interaction/reservations', label: t('حجوزاتي', 'My bookings'), icon: 'event' };
    const help: Item[] = [
      { href: '/settings', label: t('الإعدادات', 'Settings'), icon: 'settings', exact: true },
      { href: '/settings/help', label: t('المساعدة والدعم', 'Help & support'), icon: 'support' },
    ];
    const seller: Item[] = store
      ? [
          { href: `/market/store/${store.id}`, label: t('لوحة المحل', 'Store dashboard'), icon: 'store', exact: true },
          { href: `/market/store/${store.id}/products`, label: t('منتجاتي', 'My products'), icon: 'box' },
          { href: `/interaction/store/${store.id}/reservations`, label: t('الحجوزات', 'Bookings'), icon: 'event' },
          { href: `/interaction/store/${store.id}/reviews`, label: t('التقييمات', 'Reviews'), icon: 'star' },
          { href: `/market/store/${store.id}/insights`, label: t('أداء المحل', 'Store performance'), icon: 'insights' },
          { href: `/market/store/${store.id}/subscription`, label: t('الباقات والإعلانات', 'Plans and ads'), icon: 'campaign' },
          { href: `/market/store/${store.id}/settings`, label: t('إعدادات المحل', 'Store settings'), icon: 'tune' },
        ]
      : [];
    const storeLinks: Item[] = [
      ...stores.map((s) => ({ href: `/market/store/${s.id}`, label: s.name, icon: 'store' as const })),
      ...(stores.length ? [] : [{ href: '/account/merchant', label: t('سجّل أو وثّق محلّك', 'Register or verify a store'), icon: 'addStore' as const }]),
    ];
    return { main, discover, bookings, help, seller, store, storeLinks, path: sectionOf(path) };
  }, [t, profile, isLoading, path, badges.offers, badges.chats]);
}

/** The menu, in the order people use it. What belongs to the account and the notifications live at the top of the page. */
function SidebarContent({ nav, narrow, onNavigate }: { nav: ReturnType<typeof useNavigation>; narrow?: boolean; onNavigate?: () => void }) {
  const { t } = useFormat();
  const list = { path: nav.path, narrow, onNavigate };
  const foot = <div className="mt-auto border-t border-line pt-3">{nav.store && <NavList items={[{ href: '/home', label: t('ارجع للشراء', 'Back to buying'), icon: 'bag', exact: true }]} {...list} />}<NavList items={nav.help} {...list} /></div>;
  if (nav.store) {
    return (
      <>
        <div className={cn('mb-3 flex items-center gap-3 rounded-control border border-line p-2.5', narrow && 'max-xl:hidden')}>
          <IconTile name="store" size={36} />
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-semibold">{nav.store.name || t('محلّي', 'My store')}</p>
            {nav.store.name && <p className="flex items-center gap-1 text-[12.5px] text-success"><Icon name="verifiedFill" size={13} />{t('محل موثّق', 'Verified store')}</p>}
          </div>
        </div>
        <div className="pb-4"><NavList items={[nav.seller[0]!, nav.main[2]!, ...nav.seller.slice(1)]} {...list} /></div>
        {foot}
      </>
    );
  }
  return (
    <>
      <ButtonLink href="/new-request" onClick={onNavigate} icon="add" block title={narrow ? t('اطلب قطعة', 'Request a part') : undefined} className={cn('mb-3', narrow && 'max-xl:px-0')}><span className={narrow ? 'max-xl:sr-only' : undefined}>{t('اطلب قطعة', 'Request a part')}</span></ButtonLink>
      <NavList items={nav.main.slice(0, 3).concat(nav.bookings)} {...list} />
      <NavList title={t('اكتشف', 'Discover')} items={nav.discover} {...list} />
      <div className="pb-4"><NavList title={t('محلاتك', 'Your stores')} items={nav.storeLinks} {...list} /></div>
      {foot}
    </>
  );
}

function Brand({ narrow }: { narrow?: boolean }) {
  const { t } = useFormat();
  return (
    <Link href="/home" className="press flex items-center gap-2.5 rounded-control p-1">
      <BrandMark key={usePathname()} size={34} />
      <span className={cn('text-[17px] font-bold', narrow && 'max-xl:sr-only')}>{t('موجود فين؟', 'Mawgood Fen')}</span>
    </Link>
  );
}

/** The bar at the top. It lifts off the page once something scrolls under it; on phones it then names the page. */
function Bar({ title, fixed, children }: { title: string; /** The page below doesn't scroll, so the bar always keeps its line. */ fixed: boolean; children: (name: React.ReactNode) => React.ReactNode }) {
  const { t } = useFormat();
  const raised = useScrolled(4) || fixed;
  const away = useScrolled(76) && title !== '';
  const path = usePathname();
  return (
    <header className="bar sticky top-0 z-30 h-16 flex-none" data-raised={raised || undefined}>
      {children(
        <div className="flex min-w-0 items-center lg:hidden">
          <Link href="/home" className="press flex flex-none items-center gap-2.5 rounded-control p-1"><BrandMark key={path} size={34} /><span className={away ? 'sr-only' : 'enter text-[17px] font-bold max-[339px]:text-[14.5px]'}>{t('موجود فين؟', 'Mawgood Fen')}</span></Link>
          {away && <span aria-hidden className="enter truncate ps-1.5 text-[16px] font-bold">{title}</span>}
        </div>,
      )}
      {raised && !fixed && <span aria-hidden className="read absolute inset-x-0 -bottom-px h-0.5 bg-primary" />}
    </header>
  );
}

function SearchBox() {
  const { t } = useFormat();
  const router = useRouter();
  const [text, setText] = useState('');
  return (
    <form role="search" className="relative w-full max-w-md" onSubmit={(e) => { e.preventDefault(); router.push(`/market/products?${new URLSearchParams({ q: text.trim() })}`); }}>
      <Icon name="search" size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-muted" />
      <input type="search" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} aria-label={t('دوّر على قطعة', 'Search for a part')} placeholder={t('دوّر على قطعة أو رقمها', 'Search by part name or number')}
        className="h-10 w-full rounded-control border border-line-strong/70 bg-surface ps-10 pe-4 text-[14px] transition-[border-color,box-shadow] placeholder:text-muted hover:border-line-strong focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20" />
    </form>
  );
}

/** Pages the menu on wide screens already leads to; "Back" would only repeat it there. */
const inMenu = /^\/(market\/(products|radar)|market\/store\/[^/]+(\/(products|insights|subscription|settings))?|interaction\/store\/[^/]+\/reservations|settings\/(help|cars))$/;
type PageState = { title: string; full: boolean; bare?: boolean };
const noPage: PageState = { title: '', full: false };
const PageContext = createContext<{ page: PageState; setPage: (page: PageState) => void } | null>(null);

/** The photograph above each part of the website on wide screens. Pages about one thing (an offer, a booking) show that thing instead. */
const covers: [RegExp, StageArt][] = [
  [/^\/requests$/, 'onboarding-offers'], [/^\/new-request$/, 'onboarding-parts'], [/^\/interaction\/reservations$/, 'onboarding-stores'], [/^\/market\/products$/, 'intro-nearby-stores'],
  [/^\/market\/radar$/, 'brake-assembly'], [/^\/interaction\/notifications$/, 'onboarding-parts'], [/^\/interaction\/support(\/.*)?$/, 'intro-compare-parts'],
  [/^\/settings$/, 'brake-assembly'], [/^\/settings\/cars$/, 'onboarding-parts'], [/^\/account\/merchant$/, 'onboarding-stores'], [/^\/interaction\/store\/[^/]+\/reservations$/, 'onboarding-offers'], [/^\/market\/store\/[^/]+\/products$/, 'onboarding-parts'], [/^\/market\/store\/[^/]+\/insights$/, 'intro-compare-parts'],
  [/^\/market\/store\/[^/]+\/subscription$/, 'intro-nearby-stores'], [/^\/market\/store\/[^/]+\/settings$/, 'onboarding-stores'],
];

/** Every screen: a title, an optional way back and its actions. `width` follows how the content reads best. */
export function Page({ title, lead, back, actions, children, width = 'wide', full = false, bare = false, quiet = false }: { title: string; /** What the page is for, in one line. */ lead?: React.ReactNode; back?: string | boolean; actions?: React.ReactNode; children: React.ReactNode; width?: 'reading' | 'form' | 'wide'; full?: boolean; bare?: boolean; /** The content starts with its own big title, so wide screens keep this one small. */ quiet?: boolean }) {
  const { t } = useFormat();
  const router = useRouter();
  const context = use(PageContext);
  const setPage = context?.setPage;
  const path = usePathname();
  const [staged, setStaged] = useState(false);
  const cover = !full && !bare && !quiet && !staged ? covers.find(([match]) => match.test(path))?.[1] : undefined;
  useEffect(() => {
    setPage?.({ title, full, bare });
    document.title = `${title} · ${t('موجود فين؟', 'Mawgood Fen')}`;
  }, [title, full, bare, setPage, t]);
  // Pages without this frame (Home) must not inherit the last page's name or height.
  useEffect(() => () => setPage?.(noPage), [setPage]);
  return (
    <div className={cn('mx-auto w-full', full ? 'fade flex min-h-0 flex-1 flex-col' : 'page-in px-4 pb-10 pt-3 sm:px-6 lg:px-8 lg:pb-14 lg:pt-7', context ? 'max-w-[1440px]' : 'max-w-[864px]')}>
      {/* Every page starts at the same edge, however wide its content is. Under a cover it takes the cover's width. */}
      <div className={cn(full && 'flex min-h-0 flex-1 flex-col', !cover && !staged && { reading: 'max-lg:mx-auto max-w-[800px]', form: 'max-lg:mx-auto max-w-[1000px]', wide: '' }[width])}>
      {bare ? <h1 className="sr-only">{title}</h1> : (
        <div className={cn('mb-4 flex min-h-11 items-center gap-1.5 lg:min-h-0 lg:flex-wrap lg:gap-x-4 lg:gap-y-1', quiet ? 'lg:mb-4 lg:gap-x-3' : 'lg:mb-7', full && 'mb-0 border-b border-line px-4 py-2 lg:mb-0 lg:px-6',
          cover && 'scene night-wide lg:relative lg:isolate lg:min-h-[216px] lg:content-center lg:items-end lg:overflow-hidden lg:rounded-hero lg:bg-[#0a0d18] lg:px-11 lg:py-9 lg:shadow-raised')}>
          {cover && <Shot key={cover} art={cover} wide className="absolute inset-y-0 end-0 -z-10 hidden w-[60%] lg:block" />}
          {back && (
            <div className={cn('contents lg:block', !quiet && 'lg:basis-full', inMenu.test(path) && 'lg:hidden')}><button type="button" aria-label={t('رجوع', 'Back')} onClick={() => (window.history.length > 1 && document.referrer !== '' || window.navigation?.canGoBack ? router.back() : router.push(typeof back === 'string' ? back : '/home'))}
              className="press [--press:.94] -ms-3 grid size-11 flex-none place-items-center rounded-full hover:bg-sunken lg:-ms-2 lg:flex lg:h-8 lg:w-auto lg:items-center lg:gap-1.5 lg:rounded-small lg:px-2 lg:text-[13.5px] lg:font-medium lg:text-muted lg:hover:text-text">
              <Icon name="back" size={15} /><span className="max-lg:hidden">{t('رجوع', 'Back')}</span>
            </button></div>
          )}
          <div className={cn('min-w-0 flex-1', quiet && back && !inMenu.test(path) && 'lg:border-s lg:border-line-strong lg:ps-4')}>
            <h1 className={cn('text-[22px]', cover ? 'lg:text-[42px]' : quiet ? 'lg:text-[13.5px] lg:font-medium lg:tracking-normal lg:text-muted' : 'lg:text-[32px]')}>{title}</h1>
            {lead && <p className={cn('mt-0.5 text-[14.5px] text-muted', cover ? 'lg:mt-1.5 lg:max-w-[30rem] lg:text-[17px]' : 'lg:text-[15.5px]')}>{lead}</p>}
          </div>
          {actions}
        </div>
      )}
      <StageContext value={setStaged}>{children}</StageContext>
      </div>
    </div>
  );
}
declare global {
  interface Window {
    navigation?: { canGoBack: boolean };
  }
}

const bare = /^\/(onboarding|account\/(auth|reset|callback)|privacy)(\/|$)/;

export function Shell({ children }: { children: React.ReactNode }) {
  const f = useFormat();
  const { t } = f;
  const path = usePathname();
  const badges = useBadges();
  const nav = useNavigation(badges);
  const session = useSession();
  const config = useConfig();
  const [menu, setMenu] = useState(false);
  const [page, setPage] = useState<PageState>(noPage);
  const main = useRef<HTMLElement>(null);
  useArrivals(main, page.full);
  const alone = bare.test(path);
  useWay(path, main, sectionOf(path) !== path || path === '/new-request', alone);
  useIconTaps();
  const context = useMemo(() => ({ page, setPage }), [page]);

  if (!configured) {
    return (
      <Message icon="linkOff" title={t('الموقع محتاج إعداد', 'The website is not set up yet')}>
        {t('ضيف عنوان المشروع والمفتاح العام في ملف ‎.env.local وشغّل الموقع تاني.', 'Add the project URL and publishable key to .env.local, then start the website again.')}
      </Message>
    );
  }
  if (config.maintenance) {
    return <Message icon="tool" title={t('صيانة سريعة', 'Quick maintenance')} action={<Button icon="refresh" onClick={config.retry}>{t('جرّب تاني', 'Try again')}</Button>}>{t(...config.maintenanceText)}</Message>;
  }
  // A new path is a new page, so React hands the old one to the browser to lead out.
  const now = <SessionGate><ViewTransition key={path} enter="page" exit="page" default="none">{children}</ViewTransition></SessionGate>;
  if (alone) return now;

  const tabs = nav.main.slice(0, 4).map((item) => ({ ...item, here: isHere(nav.path, item) })) as [Tab, Tab, Tab, Tab];
  return (
    <PageContext value={context}>
      <a href="#page" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[90] focus:rounded-control focus:bg-surface focus:px-4 focus:py-3 focus:shadow-raised">{t('انتقل للمحتوى', 'Skip to content')}</a>
      <div className="flex min-h-dvh">
        <aside className="night sticky top-0 hidden h-dvh w-[76px] flex-none flex-col bg-surface lg:flex xl:w-[264px]">
          <div className="flex h-16 flex-none items-center px-4 max-xl:justify-center"><Brand narrow /></div>
          <nav aria-label={t('التنقل الرئيسي', 'Main navigation')} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4 pt-2 [scrollbar-width:thin]"><LayoutGroup id="rail"><SidebarContent nav={nav} narrow /></LayoutGroup></nav>
        </aside>
        <div className={cn('flex min-w-0 flex-1 flex-col', page.full && 'h-dvh')}>
          <Bar title={page.title} fixed={page.full}>{(name) => (
            // As wide as the page below it, so both share their edges on every screen.
            <div className="mx-auto flex h-full w-full max-w-[1440px] items-center gap-2 px-3 sm:px-6 lg:px-8">
            <IconButton name="menu" label={t('القائمة', 'Menu')} className="lg:hidden" onClick={() => setMenu(true)} />
            {name}
            <div className="hidden flex-1 md:block md:px-4 lg:px-0"><SearchBox /></div>
            <div className="ms-auto flex items-center gap-1 lg:gap-2">
              <IconLink href="/market/products" name="search" label={t('دوّر على قطعة', 'Search for a part')} className="md:hidden" />
              <IconLink href="/interaction/notifications" name="notification" badge={badges.alerts} label={badges.alerts ? t(`الإشعارات، ${badgeText(badges.alerts)} جديد`, `Notifications, ${badgeText(badges.alerts)} new`) : t('الإشعارات', 'Notifications')} />
              {session.active ? (
                <AccountMenu email={session.active.email} />
              ) : (
                session.ready && <ButtonLink href={authPath(path)} size="sm" className="hidden sm:inline-flex">{t('سجّل دخولك', 'Sign in')}</ButtonLink>
              )}
            </div>
            </div>
          )}</Bar>
          <main ref={main} id="page" tabIndex={-1} className={cn('flex min-w-0 flex-1 flex-col overflow-x-clip focus:outline-none', page.full && 'min-h-0')}>
            {now}
          </main>
          {!page.full && <Footer selling={Boolean(nav.store)} asking={page.bare || path === '/new-request' || /^\/(settings|account|profile|interaction\/(support|notification-preferences))/.test(path)} />}
        </div>
      </div>
      <ToTop />
      <TabBar tabs={tabs} hidden={page.full && path !== '/messages'} />
      <Primitive.Root open={menu} onOpenChange={setMenu}>
        <Primitive.Portal>
          <Primitive.Overlay className="fade fixed inset-0 z-40 bg-midnight/50" />
          <Primitive.Content aria-describedby={undefined} className="night drawer fixed inset-y-0 start-0 z-50 flex w-[min(320px,88vw)] flex-col bg-surface shadow-raised focus:outline-none">
            <div className="flex items-center justify-between p-4">
              <Primitive.Title asChild><div><Brand /></div></Primitive.Title>
              <IconButton name="close" size={16} label={t('إغلاق القائمة', 'Close menu')} onClick={() => setMenu(false)} />
            </div>
            <nav aria-label={t('القائمة', 'Menu')} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-6"><LayoutGroup id="drawer"><SidebarContent nav={nav} onNavigate={() => setMenu(false)} /></LayoutGroup></nav>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </PageContext>
  );
}

/** Closes every page with what the menu beside it does not have: parts by kind, help and the way into selling. */
function Footer({ selling, asking }: { selling: boolean; /** Asking for a part is what the page is for, or far from what it is about. */ asking: boolean }) {
  const f = useFormat();
  const { t, n } = f;
  const columns: [string, [string, string][]][] = [
    [t('قطع في المحلات', 'Parts in stores'), partGroups.map((group) => [`/market/products?group=${group}`, f.choice(group)])],
    [t('للتجار', 'For stores'), [['/account/merchant', t('وثّق محلك', 'Verify your store')], ['/account/merchant-mode', t('وضع التاجر', 'Selling mode')]]],
    [t('مساعدة', 'Help'), [['/settings/help', t('أسئلة شائعة', 'Common questions')], ['/interaction/support', t('كلّم الدعم', 'Contact support')], ['/settings/language', t('اللغة', 'Language')]]],
    [t('عن الموقع', 'About'), [['/settings/about', t('عن موجود فين', 'About Mawgood Fen')], ['/privacy', t('الخصوصية', 'Privacy')]]],
  ];
  return (
    <footer className="night mt-16 bg-surface pb-28 lg:mt-20 lg:pb-0">
      <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-8">
        {!selling && !asking && (
          <div className="relative isolate -mx-5 overflow-clip border-b border-line px-5 pb-10 pt-60 sm:-mx-8 sm:px-8 sm:py-20 lg:py-28">
            <ScrollTurbo className="turbo-side -z-10 max-sm:bottom-auto max-sm:h-72 sm:start-auto sm:w-[56%] lg:w-1/2" />
            <p className="say max-w-[13em] text-balance text-[28px] font-bold leading-snug sm:text-[34px] lg:text-[46px] lg:leading-[1.2]">{t('ابعت طلب واحد، والمحلات القريبة تبعتلك أسعارها.', 'Send one request and nearby stores send you their prices.').split(' ').flatMap((word, i) => [<span key={i} style={{ '--i': i } as React.CSSProperties}>{word}</span>, ' '])}</p>
            <ButtonLink href="/new-request" variant="navy" size="lg" icon="add" className="mt-7 max-sm:w-full lg:mt-9">{t('ابدأ طلبك', 'Start your request')}</ButtonLink>
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 py-10 md:grid-cols-4 lg:py-12 xl:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="col-span-full flex items-start gap-3.5 xl:col-span-1"><BrandMark size={42} /><div><p className="text-[17px] font-bold">{t('موجود فين؟', 'Mawgood Fen')}</p><p className="mt-0.5 max-w-[17rem] text-[14px] text-muted">{t('أسهل طريقة تلاقي بيها قطعة غيار عربيتك.', 'Find the spare part your car needs.')}</p></div></div>
          {columns.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <p className="text-[14px] font-semibold">{title}</p>
              <ul className="mt-2.5 space-y-0.5">{links.map(([href, label]) => <li key={href}><Link href={href} className="inline-flex min-h-9 items-center text-[14.5px] text-muted underline-offset-4 transition-colors hover:text-text hover:underline">{label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
        <p className="border-t border-line py-6 text-[13px] text-muted">{n(t(`© ${egyptNow().getFullYear()} موجود فين. كل عرض بيوصلك من محل قطع غيار، والشراء بينك وبين المحل.`, `© ${egyptNow().getFullYear()} Mawgood Fen. Every offer comes from a spare-parts store, and the purchase is between you and the store.`))}</p>
      </div>
    </footer>
  );
}

export function Message({ icon, title, children, action }: { icon: IconName; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <main id="page" tabIndex={-1} className="grid min-h-dvh place-items-center p-6 text-center focus:outline-none">
      <div className="max-w-md space-y-4">
        <div className="flex justify-center"><BrandMark size={56} /></div>
        <div className="flex justify-center"><IconTile name={icon} size={60} /></div>
        <h1 className="text-[24px]">{title}</h1>
        <p className="text-muted">{children}</p>
        {action}
      </div>
    </main>
  );
}

/** Sends people through the steps the app insists on: a new password, the second factor, then Google details. */
function SessionGate({ children }: { children: React.ReactNode }) {
  const { user, recovery, secondFactor, active, ready } = useSession();
  const profile = useProfile();
  const path = usePathname();
  const query = useSearchParams();
  const router = useRouter();
  const here = `${path}${query.size ? `?${query}` : ''}`;
  const details = Boolean(active && profile.data && needsGoogleDetails(active, profile.data));
  const open = path === '/privacy' || path === '/account/delete';
  const target = !ready || !user || open
    ? null
    : recovery
      ? path === '/account/reset' ? null : '/account/reset'
      : secondFactor
        ? path === '/account/auth' ? null : authPath(safeNext(here))
        : details
          ? path === '/account/profile' ? null : `/account/profile?${new URLSearchParams({ continue: safeNext(path === '/account/auth' ? query.get('next') : here) })}`
          : null;
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  return target ? <div className="p-6"><Loading /></div> : children;
}

/** Shows a page to signed-in people and an invitation to sign in to everyone else. */
export function Protected({ children, icon = 'lockOpen', title, message, part }: { children: React.ReactNode; icon?: IconName; title?: string; message?: string; part?: string | null }) {
  const { ready, active } = useSession();
  const { t } = useFormat();
  const path = usePathname();
  const query = useSearchParams();
  if (!ready) return <Loading />;
  if (active) return children;
  const next = `${path}${query.size ? `?${query}` : ''}`;
  const [art, points] = (stages[icon] ?? stages.box!)(t);
  return (
    <Stage art={art} points={points} title={title ?? t('سجّل دخولك الأول', 'Sign in to continue')} text={message ?? t('سجّل دخولك عشان تطلب قطع وتستقبل عروض.', 'Sign in to request parts and receive offers.')}
      note={part && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-[14px]"><Icon name="search" size={15} />{t(`طلبك: ${part}`, `Your request: ${part}`)}</p>}
      actions={<>
        <ButtonLink href={authPath(next, 'register')} size="lg" icon="personAdd">{t('اعمل حساب', 'Create account')}</ButtonLink>
        <ButtonLink href={authPath(next)} size="lg" variant="navy" icon="login">{t('عندي حساب، سجّل دخولي', 'I have an account, sign in')}</ButtonLink>
      </>} />
  );
}
type T = (ar: string, en: string) => string;
/** The picture and the three things a page brings, by the icon the page is known by. */
export const stages: Partial<Record<IconName, (t: T) => [StageArt, Point[]]>> = {
  box: (t) => ['onboarding-parts', [['store', t('عروض من محلات قريبة منك', 'Offers from stores near you')], ['compare', t('قارن السعر والحالة قبل ما تختار', 'Compare price and condition before you pick')], ['chat', t('كلّم المحل واحجز من هنا', 'Chat with the store and reserve here')]]],
  chat: (t) => ['intro-compare-parts', chatPoints(t)],
  event: (t) => ['onboarding-stores', bookingSteps(t)],
  notification: (t) => ['onboarding-offers', [['offer', t('عرض جديد على طلبك', 'A new offer on your request')], ['chat', t('رد من محل على رسالتك', 'A store replied to your message')], ['event', t('تحديث على حجزك', 'An update to your booking')]]],
  radar: (t) => ['brake-assembly', [['search', t('احفظ القطعة اللي بتدور عليها', 'Save the part you are looking for')], ['store', t('محل قريب يعرضها', 'A nearby store offers it')], ['notification', t('يوصلك إشعار باسم القطعة والمحل', 'You get an alert with the part and the store')]]],
  support: (t) => ['intro-compare-parts', [['addComment', t('اكتب مشكلتك أو سؤالك', 'Write your problem or question')], ['chat', t('تابع الردود في نفس الطلب', 'Follow the replies on the same ticket')], ['notification', t('يوصلك إشعار لما نرد', 'You get an alert when we reply')]]],
  store: (t) => ['intro-nearby-stores', [['inbox', t('توصلك طلبات من مشترين قريبين', 'Requests from buyers near you')], ['offer', t('ابعت عرضك في ثواني', 'Send your offer in seconds')], ['event', t('نظّم الحجوزات والرسائل في مكان واحد', 'Bookings and chats in one place')]]],
};
export const chatPoints = (t: T): Point[] => [
  ['offer', t('المحادثة بتبدأ من عرض على طلب', 'A chat starts from an offer on a request')], ['event', t('اتفقوا على الاستلام واحجز القطعة', 'Agree on pickup and reserve the part')],
  ['shield', t('خلّي الكلام والدفع جوه التطبيق عشان أمانك', 'Keep chats in the app to stay protected')],
];
export const bookingSteps = (t: T): Point[] => [
  ['offer', t('اختار العرض المناسب واحجز القطعة', 'Pick an offer and reserve the part')], ['store', t('المحل يأكد الحجز ويحدد مدته', 'The store confirms and sets how long it is held')], ['box', t('استلم القطعة قبل ما الحجز ينتهي', 'Pick it up before the booking ends')],
];

/** For pages that only open once the person has a name: the way to add it, and back here after. */
export function WithDetails({ icon = 'store', title, children }: { icon?: IconName; title: string; children: React.ReactNode }) {
  const profile = useProfile();
  const { t } = useFormat();
  const path = usePathname();
  if (!profile.data || profile.data.name || profile.data.deleting) return children;
  const [art, points] = (stages[icon] ?? stages.box!)(t);
  return <Stage art={art} points={points} title={title} text={t('كمّل بيانات حسابك الأول.', 'Add your account details first.')} actions={<ButtonLink href={`/account/profile?${new URLSearchParams({ continue: path })}`} size="lg" icon="badge">{t('كمّل بياناتك', 'Add your details')}</ButtonLink>} />;
}
