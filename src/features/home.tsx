'use client';
/* eslint-disable @next/next/no-img-element -- fixed local artwork */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useConfig, useFormat, usePreferences, useProfile, useSession } from '@/app/providers';
import { artSet, Panel } from '@/components/brand';
import { Dialog } from '@/components/dialogs';
import { Icon, IconTile, type IconName } from '@/components/icon';
import { RequestProgress, useOwner } from '@/components/market-ui';
import { toast } from '@/components/toast';
import { Block, Button, ButtonLink, Card, CardLink, Chip, Count, Empty, IconButton, Input, Pill, StatusPill } from '@/components/ui';
import { cn } from '@/lib/cn';
import { carKey, carName, rememberSearch, saveGarage, smartMatchPath } from '@/lib/discovery';
import { appContent, reservations } from '@/lib/interaction';
import { env } from '@/lib/env';
import { egyptNow } from '@/lib/format';
import { myRequests, products } from '@/lib/market';
import { type CatalogPart, exactPart, matchesSearch, normalizePart, partCatalog, partGroups, searchParts } from '@/lib/parts';
import { type Row, id, num, txt, when } from '@/lib/row';
import { watch } from '@/lib/supabase';
import { ProductCard } from './products';

export const requestPath = (name = '', group?: string | null, camera = false) => {
  const query = new URLSearchParams({ ...(camera && { camera: '1' }), ...(name && { part: name }), ...(group && { group }) });
  return `/new-request${query.size ? `?${query}` : ''}`;
};

const wideScreen = '(min-width: 1024px)';
const useWide = () => useSyncExternalStore((l) => { const q = matchMedia(wideScreen); q.addEventListener('change', l); return () => q.removeEventListener('change', l); }, () => matchMedia(wideScreen).matches, () => false);

function useActiveRequest() {
  const { user, active } = useSession();
  const client = useQueryClient();
  const key = ['home-request', user?.id];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(active),
    refetchInterval: 30_000,
    queryFn: async () => {
      const now = Date.now();
      return (await myRequests('active', 0)).find((r) => {
        const expiry = when(r, 'expires_at');
        return txt(r, 'status') === 'selected' || (['searching', 'offers_received'].includes(txt(r, 'status')) && (!expiry || expiry.getTime() > now));
      }) ?? null;
    },
  });
  const request = id(query.data);
  useEffect(() => {
    if (!request) return;
    return watch([{ table: 'requests', column: 'id', value: request }, { table: 'offers', column: 'request_id', value: request }], () => void client.invalidateQueries({ queryKey: ['home-request'] }));
  }, [request, client]);
  return active ? query.data ?? null : null;
}

export function PartRow({ part, onPick, trailing }: { part: CatalogPart; onPick: () => void; trailing?: React.ReactNode }) {
  const f = useFormat();
  return (
    <li className="flex items-center gap-1">
      <button type="button" className="flex min-h-14 flex-1 items-center gap-3 rounded-control px-2 text-start hover:bg-sunken" onClick={onPick}>
        <IconTile name={part.icon} size={38} />
        <span><span className="block font-medium">{f.t(part.ar, part.en)}</span><span className="block text-[13px] text-muted">{f.choice(part.group)}</span></span>
      </button>
      {trailing}
    </li>
  );
}

const savedPartsKey = 'saved_catalog_parts';
const readSaved = () => { try { return JSON.parse(localStorage.getItem(savedPartsKey) ?? '[]') as string[]; } catch { return []; } };
export function CatalogDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (name: string, group: string | null) => void }) {
  const f = useFormat();
  const { t } = f;
  const [text, setText] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => { if (open) setSaved(readSaved()); }, [open]);
  const query = text.trim();
  const typed = normalizePart(query) !== '';
  const parts = (typed ? searchParts(query, partCatalog.length) : partCatalog).filter((p) => (!group || p.group === group) && (!savedOnly || saved.includes(p.id)));
  const toggle = (part: string) => {
    const next = saved.includes(part) ? saved.filter((x) => x !== part) : [...saved, part];
    try {
      localStorage.setItem(savedPartsKey, JSON.stringify(next));
      setSaved(next);
    } catch {
      toast(t('التغيير متحفظش. جرّب تاني.', 'Could not save the change. Try again.'), { tone: 'danger' });
    }
  };
  const none = savedOnly && !typed && !group;
  return (
    <Dialog open={open} onClose={onClose} title={t('دليل قطع الغيار', 'Parts list')} wide>
      <Input icon="search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('دوّر على قطعة', 'Find a part')} aria-label={t('دوّر على قطعة', 'Find a part')} />
      <div className="my-3 flex flex-wrap gap-2">
        <Chip icon="bookmark" selected={savedOnly} onClick={() => setSavedOnly(!savedOnly)}>{t('القطع المحفوظة', 'Saved parts')}</Chip>
        <Chip selected={!group} onClick={() => setGroup(null)}>{t('كل الأنواع', 'All categories')}</Chip>
        {partGroups.map((g) => <Chip key={g} selected={group === g} onClick={() => setGroup(group === g ? null : g)}>{f.choice(g)}</Chip>)}
      </div>
      <p role="status" className="text-[13.5px] text-muted">{f.count(parts.length, { one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' }, ['part', 'parts'])}</p>
      {parts.length ? (
        <ul className="mt-2 grid gap-x-4 sm:grid-cols-2">
          {parts.map((part) => {
            const name = t(part.ar, part.en);
            const on = saved.includes(part.id);
            return <PartRow key={part.id} part={part} onPick={() => onPick(name, part.group)} trailing={<IconButton name={on ? 'bookmarkFill' : 'bookmark'} active={on} aria-pressed={on} label={on ? t(`شيل ${name} من المحفوظات`, `Remove ${name} from saved parts`) : t(`احفظ ${name}`, `Save ${name}`)} onClick={() => toggle(part.id)} />} />;
          })}
        </ul>
      ) : (
        <Empty plain icon={savedOnly ? 'bookmark' : 'searchOff'} title={none ? t('لسه مفيش قطع محفوظة', 'No saved parts yet') : t('ملقيناش القطعة دي', 'No parts found')}
          action={typed && !savedOnly && <Button variant="outline" onClick={() => onPick(query, null)}>{t(`اطلب "${query}"`, `Request "${query}"`)}</Button>}>
          {none ? t('احفظ أي قطعة من الدليل عشان ترجع لها بسهولة.', 'Save a part to find it here later.') : t('جرّب اسم تاني أو غيّر نوع القطعة.', 'Try another name or change the category.')}
        </Empty>
      )}
    </Dialog>
  );
}

function PartSearch({ hero, onPick, shopping }: { hero: boolean; shopping: boolean; onPick: (name: string, group?: string | null) => void }) {
  const f = useFormat();
  const { t } = f;
  const { requests } = useConfig();
  const { active } = useSession();
  const router = useRouter();
  const d = useOwner();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const query = text.trim();
  const typed = normalizePart(query);
  const recents = d.searchHistory ? d.recentSearches : [];
  const recent = open ? recents.filter((item) => !typed || matchesSearch(item, query)).slice(0, typed ? 2 : 5) : [];
  const parts = open && d.suggestions ? searchParts(query, 5) : [];
  const asTyped = open && typed && ![...parts.flatMap((p) => [p.ar, p.en]), ...recent].some((name) => normalizePart(name) === typed);
  const submit = () => {
    const exact = exactPart(query);
    onPick(exact ? t(exact.ar, exact.en) : query, exact?.group);
  };
  const row = 'flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-start hover:bg-sunken';
  return (
    <div ref={box} className="relative" onBlur={(e) => !box.current?.contains(e.relatedTarget) && setOpen(false)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <form role="search" className={cn('flex items-center gap-1 rounded-full p-1.5 ps-4', hero ? 'bg-white text-[#14132B] shadow-raised' : 'border border-control-line bg-surface')} onSubmit={(e) => { e.preventDefault(); setOpen(false); submit(); }}>
        <Icon name="search" size={21} className="opacity-60" />
        <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setOpen(true)} aria-label={t('اسم القطعة', 'Part name')} placeholder={t('مثلاً تيل فرامل كورولا', 'Try Corolla brake pads')} enterKeyHint="search" autoComplete="off" className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-[16px] outline-none placeholder:opacity-60" />
        {text && <IconButton name="close" size={18} className="text-inherit hover:bg-black/5" label={t('امسح البحث', 'Clear search')} onClick={() => setText('')} />}
        {!shopping && requests && <IconButton name="camera" className="text-inherit hover:bg-black/5" label={t('صوّر القطعة', 'Photograph part')} onClick={() => router.push(requestPath(query, null, true))} />}
        <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-full press btn-fill [--tint:var(--primary)] px-4 font-semibold text-on-primary"><span className="max-sm:sr-only">{shopping ? t('دوّر في المتجر', 'Search the store') : t('ابدأ طلب', 'Start a request')}</span><Icon name="arrowForward" size={19} /></button>
      </form>
      {(recent.length > 0 || parts.length > 0 || asTyped) && (
        <Card className="absolute inset-x-0 top-full z-20 mt-2 max-h-96 overflow-auto p-2! text-text shadow-floating">
          {recent.length > 0 && <div className="flex items-center justify-between px-3 text-[13px] font-semibold text-muted">{t('بحثت عنها قبل كده', 'Recent searches')}{!typed && <Button size="sm" variant="ghost" onClick={() => d.update({ recentSearches: [] })}>{t('امسح', 'Clear')}</Button>}</div>}
          {recent.map((item) => <button key={item} type="button" className={row} onClick={() => onPick(item)}><Icon name="history" className="text-primary" />{item}</button>)}
          {parts.length > 0 && <p className="px-3 pt-2 text-[13px] font-semibold text-muted">{t('قطع شائعة', 'Common parts')}</p>}
          {parts.length > 0 && <ul>{parts.map((part) => <PartRow key={part.id} part={part} onPick={() => onPick(t(part.ar, part.en), part.group)} trailing={active && <Link href={`/market/radar?part=${encodeURIComponent(t(part.ar, part.en))}`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-sunken" aria-label={t('راقب القطعة دي', 'Watch this part')}><Icon name="radar" /></Link>} />)}</ul>}
          {asTyped && <button type="button" className={row} onClick={() => onPick(query)}><Icon name="add" className="text-primary" /><span><span className="block">{shopping ? t(`دوّر على "${query}"`, `Search for "${query}"`) : t(`اطلب "${query}"`, `Request "${query}"`)}</span>{!shopping && <span className="block text-[13px] text-muted">{t('المحلات القريبة هتبعتلك عروض', 'Nearby stores will send you offers')}</span>}</span></button>}
        </Card>
      )}
      {!open && recents.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{recents.slice(0, 4).map((item) => <button key={item} type="button" onClick={() => onPick(item)} className={cn('press [--press:.95] inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px]', hero ? 'bg-white/10 text-on-navy hover:bg-white/20' : 'bg-sunken hover:bg-line')}><Icon name="history" size={15} />{item}</button>)}</div>}
    </div>
  );
}

const drawn: { part: [string, string, string | null]; ink: React.ReactNode; accent: React.ReactNode }[] = [
  { part: ['كهرباء', 'Electrical', 'electrical'], ink: <path d="M18.5 3.5 7.5 18h7.2l-1.2 10.5L24.5 14h-7.2z" />, accent: <path d="M4 9.5h4.5M3 14h3.5M25.5 18.5H29M24 23h4" /> },
  { part: ['بطارية', 'Battery', null], ink: <><rect x="3.5" y="10" width="25" height="16.5" rx="3" /><path d="M7.5 10V6.5h5V10M19.5 10V6.5h5V10" /></>, accent: <path d="M8 18.2h5M19 18.2h5M21.5 15.7v5" /> },
  { part: ['زيت', 'Oil', null], ink: <path d="M16 3.5c5.2 6 9 10.7 9 15.5a9 9 0 0 1-18 0c0-4.8 3.8-9.5 9-15.5z" />, accent: <path d="M11.5 19.5a4.5 4.5 0 0 0 4.5 4.5" /> },
  { part: ['كاوتش', 'Tires', null], ink: <><circle cx="16" cy="16" r="12.5" /><circle cx="16" cy="16" r="7.8" /></>, accent: <><circle cx="16" cy="16" r="2" /><path d="M16 14V8.2M17.9 15.4l5.5-1.8M17.2 17.6l3.4 4.7M14.8 17.6l-3.4 4.7M14.1 15.4l-5.5-1.8" /></> },
  { part: ['تكييف', 'A/C', null], ink: <path d="M16 3.5v25M5.2 9.75l21.6 12.5M26.8 9.75 5.2 22.25" />, accent: <path d="m12.5 5.5 3.5 3.5 3.5-3.5M12.5 26.5l3.5-3.5 3.5 3.5M5.2 14.3l4.8-1.3-1.3-4.8M26.8 17.7l-4.8 1.3 1.3 4.8M26.8 14.3l-4.8-1.3 1.3-4.8M5.2 17.7l4.8 1.3-1.3 4.8" /> },
];
const pictured: { part: [string, string, string]; art: string; position: string; size: string }[] = [
  { part: ['فرامل', 'Brakes', 'brakes'], art: 'parts-hero', position: '55% 40%', size: '118%' },
  { part: ['فلاتر', 'Filters', 'filters'], art: 'automotive', position: '32% 100%', size: '230%' },
  { part: ['عفشة', 'Suspension', 'suspension'], art: 'automotive', position: '96% 0%', size: '200%' },
];
function Categories({ onAll }: { onAll: () => void }) {
  const { t } = useFormat();
  return (
    <Block title={t('أنواع القطع', 'Part categories')} action={<Button size="sm" variant="ghost" end="arrowForward" className="lg:hidden" onClick={onAll}>{t('شوف الكل', 'Browse all')}</Button>}>
      <div className="grid gap-3 lg:grid-cols-[3fr_2fr] lg:gap-4">
      <div className="stagger grid grid-cols-3 gap-3 lg:gap-4">
        {pictured.map(({ part: [ar, en, group], art, position, size }) => (
          <Link key={en} href={requestPath(t(ar, en), group)} className="group drift-box press [--press:.98] relative h-36 overflow-hidden rounded-card bg-[radial-gradient(circle_at_50%_30%,#2a3048,#0c0f1b_75%)] text-white shadow-soft sm:h-44 lg:h-52">
            <span aria-hidden className="drift absolute inset-x-0 -top-3 -bottom-1 bg-no-repeat transition-[scale,rotate] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:scale-[1.07] group-hover:-rotate-2" style={{ backgroundImage: `url(/illustrations/${art}.webp)`, backgroundPosition: position, backgroundSize: size }} />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a0d18] via-[#0a0d18]/80 to-transparent px-2.5 pt-12 pb-2.5 text-[14.5px] font-bold sm:px-4 sm:pb-3.5 sm:text-[18px]">{t(ar, en)}</span>
          </Link>
        ))}
      </div>
      <Card className="grid grid-cols-5 p-2! lg:grid-cols-3 lg:grid-rows-2">
        {drawn.map(({ part: [ar, en, group], ink, accent }) => (
          <Link key={en} href={requestPath(t(ar, en), group)} className="flex flex-col items-center justify-center gap-1.5 rounded-control py-3 text-[13.5px] font-medium press hover:bg-sunken lg:text-[14.5px]">
            <svg viewBox="0 0 32 32" width="30" height="30" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><g stroke="currentColor">{ink}</g><g className="stroke-primary">{accent}</g></svg>
            {t(ar, en)}
          </Link>
        ))}
        <button type="button" onClick={onAll} className="hidden flex-col items-center justify-center gap-1.5 rounded-control py-3 text-[14.5px] font-medium text-primary press hover:bg-accent-soft lg:flex"><Icon name="search" size={26} />{t('كل القطع', 'All parts')}</button>
      </Card>
      </div>
    </Block>
  );
}

function Destination({ href, title, subtitle, art }: { href: string; title: string; subtitle: string; art: string }) {
  return (
    <Link href={href} className="group drift-box press [--press:.985] relative isolate flex min-h-44 flex-1 flex-col justify-end overflow-hidden rounded-card bg-midnight p-4 text-white lg:min-h-44 lg:p-5">
      <img {...artSet(art)} sizes="50vw" loading="lazy" alt="" className="drift absolute inset-x-0 -top-[7%] -z-20 h-[114%] w-full object-cover transition-[scale] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:scale-[1.04]" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-midnight via-midnight/70 to-transparent" />
      <span className="text-[17px] font-bold lg:text-[19px]">{title}</span><span className="text-[13.5px] text-on-navy-muted lg:text-[14px]">{subtitle}</span>
    </Link>
  );
}

const bannerPaths = ['/home', '/requests', '/new-request', '/market/products', '/market/radar', '/interaction/reservations'];
function Banner({ banner }: { banner: Row }) {
  const { t } = useFormat();
  const image = txt(banner, 'image_url');
  const raw = txt(banner, 'link');
  const inside = raw.startsWith('fen://') ? `/${raw.slice(6)}` : null;
  let outside: string | null = null;
  try { const url = new URL(raw); if (url.protocol === 'https:' && !url.username) outside = url.href; } catch { /* no link */ }
  const more = <><span className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary">{t('التفاصيل', 'Learn more')}<Icon name="arrowForward" size={16} /></span></>;
  return (
    <Card>
      {image.startsWith('/storage/v1/object/public/content-media/') && <img src={env.supabaseUrl + image} alt="" className="mb-3 h-36 w-full rounded-control object-cover" />}
      {txt(banner, 'title') && <h2 className="text-[17px]">{txt(banner, 'title')}</h2>}
      {txt(banner, 'body') && <p className="mt-1 text-muted">{txt(banner, 'body')}</p>}
      {inside && bannerPaths.includes(inside) ? <Link href={inside}>{more}</Link> : outside && <a href={outside} target="_blank" rel="noreferrer">{more}</a>}
    </Card>
  );
}

function Tracking({ request }: { request: Row }) {
  const { t, n } = useFormat();
  const count = num(request, 'offer_count') ?? 0;
  const status = txt(request, 'status');
  const offered = status !== 'selected' && (count > 0 || status === 'offers_received');
  const vehicle = [txt(request, 'make'), txt(request, 'model'), num(request, 'model_year')].filter(Boolean).join(' ');
  const path = `/market/request/${id(request)}`;
  const matched = num(request, 'matched_stores') ?? num(request, 'match_count') ?? 0;
  const views = num(request, 'store_views');
  const label = count === 0 ? t('وصلت عروض', 'Offers received') : count === 1 ? t('وصل عرض', '1 offer received') : count === 2 ? t('وصل عرضين', '2 offers received') : t(`${count <= 10 ? 'وصلت' : 'وصل'} ${n(count)} ${count <= 10 ? 'عروض' : 'عرض'}`, `${count} offers received`);
  return (
    <Panel art="onboarding-parts" dim spin className="flex h-full flex-col p-5 sm:p-7 lg:p-9">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[15px] font-semibold text-on-navy-muted">{t('تابع طلبك', 'Track your request')}</h2>{offered ? <Pill tone="success" icon="offer">{label}</Pill> : <StatusPill status={status} />}</div>
      <p className="mt-3 text-[24px] font-bold leading-tight lg:text-[34px]">{txt(request, 'title') || txt(request, 'part_name')}</p>
      {vehicle && <p className="text-on-navy-muted">{vehicle}</p>}
      <div className="-mx-3 my-6 lg:my-auto lg:py-7"><RequestProgress status={status} dark /></div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        {views !== null && <dl className="flex gap-7">{([[t('محل وصله', 'Matched'), matched], [t('شافوه', 'Viewed'), views], [t('ردّوا', 'Replied'), num(request, 'reply_count') ?? count]] as const).map(([name, value]) => <div key={name} className="flex flex-col-reverse"><dt className="text-[13px] text-on-navy-muted">{name}</dt><dd className="text-[24px] font-bold leading-tight"><Count value={value} /></dd></div>)}</dl>}
        <ButtonLink href={offered ? `${path}/offers` : path} end="arrowForward" size="lg" className="flex-1 basis-56 sm:ms-auto sm:max-w-72">{offered ? (count === 1 ? t('شوف العرض', 'View offer') : t('قارن العروض', 'Compare offers')) : t('شوف طلبك', 'View request')}</ButtonLink>
      </div>
    </Panel>
  );
}

const howSteps: [string, string, string, string][] = [
  ['اكتب طلبك', 'Describe the part', 'اسم القطعة والعربية وصورة لو عندك.', 'Part name, car model and a photo if you have one.'],
  ['المحلات تبعتلك عروض', 'Stores send offers', 'المحلات القريبة بتبعت السعر والحالة.', 'Nearby stores reply with price and condition.'],
  ['اختار واحجز', 'Pick and reserve', 'قارن العروض واحجز الأنسب ليك.', 'Compare offers and reserve the best one.'],
];

export function HomeScreen() {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const config = useConfig();
  const { role } = usePreferences();
  const { user, active } = useSession();
  const profile = useProfile();
  const d = useOwner();
  const client = useQueryClient();
  const [catalog, setCatalog] = useState(false);
  const [cars, setCars] = useState(false);
  const request = useActiveRequest();
  const booking = useQuery({ queryKey: ['home-booking', user?.id], enabled: Boolean(active), queryFn: async () => (await reservations(null, 0)).find((r) => txt(r, 'status') === 'reserved') ?? null });
  const wide = useWide();
  const parts = useQuery({ queryKey: ['home-parts'], enabled: config.store && wide, staleTime: 60_000, queryFn: () => products('', null, null, 0) });
  const content = useQuery({ queryKey: ['home-content', f.locale], queryFn: async () => (await Promise.all([appContent('home.hero', f.locale), appContent('home.banner', f.locale)])).flat(), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (!user || !active) return;
    return watch([{ table: 'reservations', column: 'customer_id', value: user.id }], () => void client.invalidateQueries({ queryKey: ['home-booking'] }));
  }, [user, active, client]);
  const now = useMemo(egyptNow, []);

  const shopping = config.store && d.searchTarget === 'store';
  const pick = (name: string, group?: string | null) => {
    if (name) rememberSearch(d.owner, name);
    setCatalog(false);
    if (shopping) router.push(`/market/products${name ? `?${new URLSearchParams({ q: name, ...(group && { group }) })}` : ''}`);
    else router.push(requestPath(name, group));
  };
  const hero = content.data?.find((r) => txt(r, 'slot') === 'home.hero' && txt(r, 'kind') === 'hero');
  const banners = content.data?.filter((r) => txt(r, 'slot') === 'home.banner' && ['banner', 'announcement'].includes(txt(r, 'kind')) && ['title', 'body', 'image_url'].some((k) => txt(r, k).trim())) ?? [];
  const name = active ? txt(profile.data, 'name').trim() : '';
  const greeting = now.getHours() < 12 ? t('صباح الخير', 'Good morning') : t('مساء الخير', now.getHours() < 17 ? 'Good afternoon' : 'Good evening');
  const area = d.activeArea;
  const sections = config.homeSections;
  const custom = sections.join() !== 'search,radar,products,requests';
  const quick: Record<string, [IconName, string, string] | false> = {
    store: config.store && sections.includes('products') && ['box', t('المتجر', 'Store'), '/market/products'],
    radar: sections.includes('radar') && ['radar', t('رادار القطع', 'Part Radar'), '/market/radar'],
    bookings: ['history', t('الحجوزات', 'Bookings'), '/interaction/reservations'],
  };
  const action = quick[d.quickAction];
  const heading = !request ? txt(hero, 'title').trim() || t('محتاج قطعة غيار؟', 'Need a spare part?') : t('بتدوّر على قطعة تانية؟', 'Looking for another part?');
  const about = txt(hero, 'body').trim() || (shopping ? t('دوّر على قطع جاهزة عند المحلات.', 'Find parts already listed by stores.') : t('اطلبها واستقبل عروض من محلات قريبة.', 'Request it and get offers from nearby stores.'));

  const carChip = d.garage.length > 0 && <Chip icon="car" onClick={() => setCars(true)}>{carName(d.garage[0]!)}</Chip>;
  const search = (
    <div className={cn('space-y-3', request && 'flex flex-1 flex-col')}>
      {carChip}
      {request ? <Card className="relative z-10 flex flex-1 flex-col justify-center p-5! lg:p-7!"><h2 className="text-[21px] lg:text-[24px]">{heading}</h2><p className="mb-5 mt-1 text-[14.5px] text-muted">{about}</p><PartSearch hero={false} shopping={shopping} onPick={pick} /></Card> : (
        <div className="drift-box relative z-10 p-6 text-on-navy sm:p-10 lg:px-12 lg:py-14">
          <Panel art="onboarding-parts" spin className="absolute! inset-0 -z-10" />
            <div className="relative max-w-[60%] pb-8 sm:max-w-lg sm:pb-14 lg:pb-9">
              <h2 className="text-[29px] leading-tight sm:text-[44px] lg:text-[54px]">{heading}</h2>
              <p className="mt-3 text-[15.5px] text-on-navy-muted sm:text-[18px]">{about}</p>
              {area && <p className="mt-3 inline-flex items-center gap-1.5 text-[14px]"><Icon name="place" size={16} className="text-sky" />{t(area.ar, area.en)}</p>}
            </div>
            <div className="lg:max-w-[min(680px,58%)]"><PartSearch hero shopping={shopping} onPick={pick} /></div>
        </div>
      )}
    </div>
  );
  const seller = role === 'seller' && (
    <CardLink href="/account/merchant" className="flex items-center gap-4"><IconTile name="store" tone="warning" size={48} /><span className="flex-1"><span className="block font-bold">{t('بيع على موجود فين', 'Sell on Mawgood Fen')}</span><span className="text-[14px] text-muted">{t('سجّل محلك واستقبل طلبات العملاء القريبين.', 'Add your store to get requests from nearby buyers.')}</span></span><Icon name="chevronForward" /></CardLink>
  );
  const destinations = (store: boolean, radar: boolean) => (store || radar) && (
    <div className="flex min-h-44 gap-3 lg:gap-4">
      {store && <Destination href="/market/products" art="onboarding-stores" title={t('قطع جاهزة في المحلات', 'Parts ready in stores')} subtitle={t('شوف الأسعار والمكان', 'Browse prices and locations')} />}
      {radar && <Destination href="/market/radar" art="brake-assembly" title={t('تنبيهات القطع', 'Part alerts')} subtitle={t('تنبيه لما القطعة تتوفر', 'Get notified when a part is available')} />}
    </div>
  );
  const matching = config.store && d.focus !== 'requests' && (d.storeCategory || d.vehicle || d.matchBudget || area) && <ButtonLink href={smartMatchPath(d)} variant="tonal" icon="sparkles" block>{t('المطابقة الذكية', 'Smart Match')}</ButtonLink>;
  const directories = <div className="space-y-3 lg:space-y-4">{d.focus !== 'requests' && destinations(config.store, d.quickAction !== 'radar')}{matching}{seller}</div>;
  const categories = <Categories onAll={() => setCatalog(true)} />;
  const steps = (
    <Block title={t('إزاي بيشتغل؟', 'How it works')} action={<ButtonLink size="sm" variant="ghost" href="/requests">{t('طلباتي', 'My requests')}</ButtonLink>}>
      <Card><ol className="grid gap-5 md:grid-cols-3">{howSteps.map(([ar, en, arBody, enBody], i) => <li key={en} className="flex gap-3.5 md:flex-col"><span aria-hidden className="grid size-9 flex-none place-items-center rounded-full bg-accent-soft font-bold text-primary">{n(i + 1)}</span><span><span className="block font-bold">{t(ar, en)}</span><span className="text-[14.5px] text-muted">{t(arBody, enBody)}</span></span></li>)}</ol></Card>
    </Block>
  );
  const tracking = request && <Tracking request={request} />;
  const reserved = booking.data && (
    <CardLink href={`/interaction/reservation/${id(booking.data)}`} className="flex items-center gap-4 lg:p-5">
      <IconTile name="event" tone="success" size={46} />
      <span className="min-w-0 flex-1"><span className="block font-bold">{t('حجز مؤكد', 'Confirmed booking')}</span><span className="block">{txt(booking.data, 'product_name')} · {txt(booking.data, 'store_name')}</span>
        <span className="text-[14px] text-muted">{txt(booking.data, 'fulfillment') === 'delivery' ? f.dateTime(when(booking.data, 'delivery_eta')) || t('بانتظار ميعاد الوصول', 'Awaiting ETA') : when(booking.data, 'hold_until') && t(`استلم قبل ${f.dateTime(when(booking.data, 'hold_until'))}`, `Pick up by ${f.dateTime(when(booking.data, 'hold_until'))}`)}</span></span>
      <Icon name="arrowForward" className="lead-arrow" />
    </CardLink>
  );
  // With a request on its way the booking and the search share the column beside it, so nothing is left empty.
  const beside = Boolean(tracking) && !custom && d.focus !== 'shopping';
  const lead = tracking ? <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">{tracking}<div className="flex flex-col gap-5">{beside && reserved}{search}</div></div> : search;
  const latest = config.store && d.focus !== 'requests' && !custom && (parts.data?.length ?? 0) > 0 && (
    <Block title={t('أحدث القطع في المحلات', 'Latest parts in stores')} className="hidden lg:block" action={<ButtonLink size="sm" variant="ghost" end="arrowForward" href="/market/products">{t('شوف الكل', 'See all')}</ButtonLink>}>
      <ul className="stagger grid grid-cols-4 gap-4 xl:grid-cols-5">{parts.data!.slice(0, 5).map((row, i) => <li key={id(row)} className={i === 4 ? 'hidden xl:block' : undefined}><ProductCard product={row} /></li>)}</ul>
    </Block>
  );

  return (
    <div className="page-in mx-auto w-full max-w-[1440px] space-y-7 px-4 py-6 sm:px-6 lg:space-y-8 lg:px-8 lg:pb-14 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[13.5px] text-muted">{f.date(now)}</p><h1 className="text-[22px] lg:text-[34px]">{name ? t(`${greeting} يا ${name}`, `${greeting}, ${name}`) : greeting}</h1></div>
        {action && <ButtonLink href={action[2]} variant="tonal" icon={action[0]}>{action[1]}</ButtonLink>}
      </div>
      {!beside && reserved}
      {banners.map((banner) => <Banner key={id(banner)} banner={banner} />)}
      {custom ? sections.map((section) => (
        <div key={section} className="space-y-3">{section === 'search' ? search : section === 'requests' ? tracking ?? steps : section === 'radar' ? d.quickAction !== 'radar' && destinations(false, true) : <>{categories}{destinations(config.store, false)}{seller}</>}</div>
      )) : d.focus === 'shopping' ? <>{directories}{lead}{categories}{!request && steps}</> : (
        <>{lead}{d.focus === 'balanced' ? <>{categories}{directories}{latest}</> : <>{categories}{seller}</>}{!request && steps}</>
      )}
      <CatalogDialog open={catalog} onClose={() => setCatalog(false)} onPick={pick} />
      <Dialog open={cars} onClose={() => setCars(false)} title={t('عربياتي', 'My cars')}>
        <ul className="space-y-1">
          {d.garage.map((car, i) => <li key={carKey(car)}><button type="button" className="flex min-h-13 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-sunken" onClick={() => { saveGarage(d.owner, [car, ...d.garage.filter((c) => c !== car)]); setCars(false); }}><Icon name={i ? 'car' : 'check'} className="text-primary" /><span>{carName(car)}{d.workshop && d.clients[carKey(car)] && <span className="block text-[13px] text-muted">{d.clients[carKey(car)]}</span>}</span></button></li>)}
        </ul>
        <ButtonLink href="/settings/cars" variant="outline" icon="edit" block className="mt-3">{t('عربياتي والصيانة', 'My cars & maintenance')}</ButtonLink>
      </Dialog>
    </div>
  );
}
