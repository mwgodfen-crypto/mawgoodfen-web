'use client';
import { useQuery } from '@tanstack/react-query';
import Link from '@/components/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, ViewTransition } from 'react';
import { useConfig, useFormat, useSession } from '@/app/providers';
import { useReport } from '@/components/dialogs';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Gallery, More, Photo, useOwner, useRows } from '@/components/market-ui';
import { Page } from '@/components/shell';
import { ShareButton, directionsLink, whatsappLink } from '@/components/share';
import { toast } from '@/components/toast';
import { Button, buttonClass, ButtonLink, Card, Chip, Empty, Facts, Failure, Input, Lead, Loading, Money, Pill, Query, Select, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { rememberProduct, rememberSearch, saveBookmark, saveSearch } from '@/lib/discovery';
import { errorText } from '@/lib/errors';
import * as market from '@/lib/market';
import { normalizePart, partGroups, productSearchQuery, searchParts } from '@/lib/parts';
import { authPath } from '@/lib/paths';
import { type Row, flag, id, num, photos, txt } from '@/lib/row';

export const productPath = (id: string) => `/market/product/${id}`;
export const groupIcon = (group: string): IconName => (({ filters: 'filter', brakes: 'brakes', electrical: 'bolt', suspension: 'suspension' }) as Record<string, IconName>)[group] ?? 'settings';
export const useAreas = () => {
  const { active } = useSession();
  return useQuery({ queryKey: ['areas'], queryFn: market.areas, enabled: Boolean(active), staleTime: Infinity });
};
export function StoreClosed() {
  const { t } = useFormat();
  return <Empty icon="store" title={t('المتجر مش متاح دلوقتي.', 'The store is currently closed.')} />;
}

/** The part last pressed. Its page shows what the card already knew while it asks for the rest. */
let opened: Row | undefined;

export function ProductCard({ product, href, row }: { product: Row; href?: string; row?: boolean }) {
  const f = useFormat();
  const { t } = f;
  const distance = num(product, 'distance_km');
  const place = distance !== null ? f.distance(distance, { away: true }) : txt(product, 'address');
  const store = txt(product, 'store_name');
  const sponsored = flag(product, 'sponsored');
  // Only the card that was pressed hands its photo over: the same part can be on a page twice.
  const [chosen, setChosen] = useState(false);
  // Paid placement is always labelled, so buyers can tell ads apart.
  const ad = sponsored && <Pill tone="brand" icon="campaign">{t('إعلان', 'Ad')}</Pill>;
  const badges = (
    <>
      {!sponsored && flag(product, 'store_featured') && <Pill tone="success" icon="verifiedFill">{t('محل مميّز', 'Featured store')}</Pill>}
      {txt(product, 'status') === 'hidden' && <Pill>{t('مخفي', 'Hidden')}</Pill>}
    </>
  );
  return (
    <Link href={href ?? productPath(id(product))} onClick={() => { if (!href) { opened = product; setChosen(true); } }} className={cn('group lift flex h-full rounded-card border border-(--card-edge,var(--line)) bg-surface shadow-soft', row ? 'items-center gap-4 p-3' : 'flex-col')}>
      <span className={cn('relative block flex-none overflow-hidden', row ? 'size-22 rounded-control' : 'w-full rounded-t-[calc(var(--r-card)-1px)]')}>
        <ViewTransition name={chosen ? `part-${id(product)}` : undefined} share="grow" default="none"><Photo path={photos(product)[0]} icon="box" className={cn('transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:scale-105', row ? 'size-22 rounded-control' : 'aspect-[4/3] w-full')} /></ViewTransition>
        {!row && ad && <span className="absolute start-2.5 top-2.5">{ad}</span>}
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col gap-1', !row && 'p-3.5')}>
        <span className="line-clamp-2 text-[15px] font-semibold leading-snug"><bdi>{txt(product, 'title')}</bdi></span>
        <Money value={num(product, 'price_minor')} className="text-[17px] font-bold" />
        {[[store, 'store'] as const, [place, 'place'] as const].map(([text, icon]) => text && (
          <span key={icon} className="flex items-center gap-1.5 text-[13px] text-muted"><Icon name={icon} size={13} /><span className="truncate"><bdi>{text}</bdi></span></span>
        ))}
        <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden">{row && ad}{badges}</span>
      </span>
    </Link>
  );
}

// Servers without "|" alternatives read the combined query as one phrase and find nothing; these keep the words as typed.
const typedOnly = new Set<string>();
async function search(query: string, group: string | null, area: string | null, offset: number) {
  const combined = productSearchQuery(query);
  const typed = combined.split(' | ')[0]!;
  const key = JSON.stringify([combined, group, area]);
  if (offset === 0) typedOnly.delete(key);
  const page = await market.products(typedOnly.has(key) ? typed : combined, group, area, offset);
  if (offset > 0 || page.length || combined === typed) return page;
  typedOnly.add(key);
  return market.products(typed, group, area, 0);
}

export function ProductsScreen() {
  const f = useFormat();
  const { t, n } = f;
  const config = useConfig();
  const path = usePathname();
  const params = useSearchParams();
  const { active } = useSession();
  const prefs = useOwner();
  const areas = useAreas().data ?? [];
  const match = params.get('match') === 'true';
  const budget = match && Number(params.get('max_price_minor')) > 0 ? Number(params.get('max_price_minor')) : null;
  const nearest = match || prefs.storeSort === 'nearby' || prefs.travelArea !== null;
  const wanted = params.get('group') ?? prefs.storeCategory;
  const group = partGroups.find((g) => g === wanted) ?? null;
  const area = params.get('area') ?? (nearest ? prefs.activeArea?.id : null) ?? null;
  const query = params.get('q')?.slice(0, 120) ?? '';

  const [text, setText] = useState(query);
  const [from, setFrom] = useState(query);
  if (from !== query) { setFrom(query); if (text.trim() !== query) setText(query); }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: Record<string, string>) => {
    clearTimeout(timer.current);
    window.history.replaceState(null, '', `${path}?${new URLSearchParams({ ...Object.fromEntries(params), ...next })}`);
  };
  const type = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => change({ q: value.trim() }), value ? 350 : 0);
  };
  const submit = (value: string, extra = {}) => {
    setText(value);
    rememberSearch(prefs.owner, value);
    change({ q: value.trim(), ...extra });
  };
  const results = useRows(['products', query, group, area || null], (offset) => search(query, group, area || null, offset), config.store);
  const rows = results.rows?.filter((row) => budget === null || (num(row, 'price_minor') ?? Infinity) <= budget) ?? [];
  const current = { query, group, area: area || null };
  const saved = prefs.savedSearches.some((s) => s.query === query && s.group === group && s.area === current.area);
  const close = searchParts(query, 4).filter((part) => normalizePart(t(part.ar, part.en)) !== normalizePart(query));
  const title = match ? t('المطابقة الذكية', 'Smart Match') : t('قطع جاهزة في المحلات', 'Parts in nearby stores');
  if (config.loaded && !config.store) return <Page title={title} back><StoreClosed /></Page>;

  return (
    <Page title={title} back width="wide">
      <div className="space-y-5">
        <Card as="section" aria-label={t('الفلاتر', 'Filters')} className="space-y-4 lg:p-4">
          {(match || budget !== null) && (
            <Lead icon="sparkles" title={t('المطابقة الذكية', 'Smart Match')}>
              {budget !== null ? t(`أقصى سعر · ${f.money(budget)}`, `Maximum price · ${f.money(budget)}`) : t('دوّر باسم القطعة وراجع السعر ومكان المحل قبل ما تتواصل معاه.', 'Search by part name and check the price and store location before getting in touch.')}
            </Lead>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <form role="search" className="min-w-0 flex-1 basis-64" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
              <Input type="search" icon="search" maxLength={120} value={text} onChange={(e) => type(e.target.value)} aria-label={t('دوّر على قطعة', 'Search for a part')} placeholder={t('دوّر على قطعة', 'Search for a part')} />
            </form>
            {areas.length > 0 && (
              <div className="w-full sm:w-64">
                <Select aria-label={t('ترتيب القطع', 'Sort parts')} value={areas.some((a) => id(a) === area) ? area! : ''} onChange={(e) => change({ area: e.target.value })}>
                  <option value="">{t('الأحدث', 'Newest first')}</option>
                  {areas.map((a) => <option key={id(a)} value={id(a)}>{t(`الأقرب لـ ${f.area(a)}`, `Nearest to ${f.area(a)}`)}</option>)}
                </Select>
              </div>
            )}
            {!match && (query || group || area) && (
              <Button variant="ghost" icon={saved ? 'bookmarkFill' : 'bookmark'} onClick={() => { saveSearch(prefs.owner, current, !saved); toast(saved ? t('شيلنا البحث المحفوظ.', 'Saved search removed.') : t('حفظنا البحث.', 'Search saved.')); }}>
                {saved ? t('احذف الفلتر المحفوظ', 'Remove saved search') : t('احفظ البحث', 'Save search')}
              </Button>
            )}
          </div>
          <div role="radiogroup" aria-label={t('نوع القطعة', 'Part type')} className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {[null, ...partGroups].map((g) => (
              <Chip key={g ?? 'all'} role="radio" aria-pressed={undefined} aria-checked={group === g} selected={group === g} icon={g ? groupIcon(g) : undefined} onClick={() => change({ group: g ?? '' })}>{g ? f.choice(g) : t('الكل', 'All')}</Chip>
            ))}
          </div>
        </Card>
        <section aria-live="polite" aria-label={t('النتايج', 'Results')}>
          {results.isPending ? <Loading grid={!prefs.storeList} rows={6} /> : !results.rows ? <Failure error={results.error} retry={() => void results.refetch()} /> : rows.length === 0 && !results.hasNextPage ? (
            <>
              {query && close.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-[14px] text-muted">{t('يمكن تقصد', 'Did you mean')}</span>
                  {close.map((part) => <Chip key={part.id} icon={part.icon} onClick={() => submit(t(part.ar, part.en), { group: part.group })}>{t(part.ar, part.en)}</Chip>)}
                </div>
              )}
              <Empty icon="bag" title={t('مفيش منتجات مطابقة', 'No matching products')} action={
                <ButtonLink icon="add" href={`/new-request?${new URLSearchParams({ ...(query && { part: query }), ...(group && { group }) })}`}>{t('اطلب قطعة غيار', 'Request a spare part')}</ButtonLink>
              }>{t('جرّب كلمة تانية أو اطلب القطعة والمحلات تبعتلك عروض.', 'Try another word, or request the part and stores will send offers.')}</Empty>
            </>
          ) : (
            <>
              <p className="mb-3 text-[14px] text-muted">
                {rows.length === 0 ? t('مفيش نتائج في الصفحة دي. اعرض أكتر عشان تكمل.', 'No matches on this page. Show more to keep looking.')
                  : results.hasNextPage ? n(t(`أكتر من ${rows.length} قطعة`, `More than ${rows.length} parts`))
                    : f.count(rows.length, { one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' }, ['part', 'parts'])}
              </p>
              <ul key={`${query}|${group}|${area}`} className={cn('stagger grid gap-4', prefs.storeList ? 'xl:grid-cols-2' : 'grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]')}>
                {rows.map((row) => <li key={id(row)}><ProductCard product={row} row={prefs.storeList} /></li>)}
              </ul>
              <More query={results} />
            </>
          )}
          {!active && rows.length > 0 && <p className="mt-6 text-center text-[13.5px] text-muted">{t('سجّل دخولك عشان ترتّب المحلات الأقرب ليك.', 'Sign in to sort stores by distance.')}</p>}
        </section>
      </div>
    </Page>
  );
}

export function ProductScreen({ id: productId }: { id: string }) {
  const f = useFormat();
  const { t } = f;
  const config = useConfig();
  const query = useQuery({ queryKey: ['product', productId], queryFn: () => market.product(productId), enabled: config.store, placeholderData: () => (opened && id(opened) === productId ? opened : undefined) });
  const title = t('تفاصيل القطعة', 'Part details');
  if (config.loaded && !config.store) return <Page title={title} back="/market/products"><StoreClosed /></Page>;
  return (
    <Page title={title} back="/market/products" quiet>
      <Query query={query} loading={<div className="grid gap-6 lg:grid-cols-2"><Skeleton className="aspect-[4/3]" /><Loading /></div>}>{(product) => <ProductDetails product={product} />}</Query>
    </Page>
  );
}

function ProductDetails({ product }: { product: Row }) {
  const f = useFormat();
  const { t } = f;
  const router = useRouter();
  const { active } = useSession();
  const prefs = useOwner();
  const report = useReport();
  const [busy, setBusy] = useState(false);
  const productId = id(product);
  const title = txt(product, 'title');
  const phone = txt(product, 'contact_phone');
  const [lat, lng, rating] = [num(product, 'latitude'), num(product, 'longitude'), num(product, 'rating')];
  const live = txt(product, 'status') === 'active';
  const saved = prefs.savedProducts.some((item) => item.id === productId);
  const owner = prefs.owner;
  useEffect(() => { if (live) rememberProduct(owner, { id: productId, title }); }, [owner, live, productId, title]);

  const chat = async () => {
    if (!active) return router.push(authPath(productPath(productId)));
    setBusy(true);
    try {
      router.push(`/interaction/chat/${await market.openProductChat(productId)}`);
    } catch (error) {
      toast(errorText(f, error), { tone: 'danger' });
      setBusy(false);
    }
  };
  const vehicle = [txt(product, 'make'), txt(product, 'model')].filter(Boolean).join(' ');
  const description = txt(product, 'description');
  const group = txt(product, 'part_group');
  // Beside the price on phones, under the photo where there is room for both.
  const about = (vehicle || description) && (
    <Card className="space-y-3">
      {vehicle && <Facts rows={[[t('العربية', 'Vehicle'), vehicle]]} />}
      {description && <p className="whitespace-pre-line text-[15px] leading-relaxed">{description}</p>}
    </Card>
  );
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr] lg:gap-8 xl:gap-10">
      <div className="space-y-5"><ViewTransition name={`part-${productId}`} share="grow" default="none"><div><Gallery paths={photos(product)} alt={title} /></div></ViewTransition><div className="hidden lg:block">{about}</div></div>
      <div className="space-y-5">
        <section className="space-y-5 lg:space-y-7 lg:rounded-hero lg:bg-surface lg:p-9 lg:shadow-soft">
        <div>
          <h2 className="text-[25px] leading-tight lg:text-[34px]"><bdi>{title}</bdi></h2>
          <Money value={num(product, 'price_minor')} className="mt-2.5 block text-[32px] font-bold lg:text-[40px]" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Pill>{f.choice(txt(product, 'condition'))}</Pill>
            <Pill>{f.choice(txt(product, 'originality'))}</Pill>
            <Pill icon={groupIcon(group)}>{f.choice(group)}</Pill>
            {txt(product, 'status') === 'hidden' && <Pill tone="warning">{t('مخفي عن المشترين', 'Hidden from buyers')}</Pill>}
          </div>
          {live && (
            <div className="-ms-3 mt-2 flex flex-wrap">
              <Button variant="ghost" size="sm" icon={saved ? 'bookmarkFill' : 'bookmark'} onClick={() => saveBookmark(owner, { id: productId, title }, !saved)}>{saved ? t('شيل من المحفوظات', 'Remove saved product') : t('احفظ المنتج', 'Save product')}</Button>
              <ShareButton path={productPath(productId)} message={t(`لقيت "${title}" بـ ${f.money(num(product, 'price_minor'))} على موجود فين`, `Found "${title}" for ${f.money(num(product, 'price_minor'))} on Mawgood Fen`)} />
            </div>
          )}
        </div>
        {flag(product, 'mine') ? (
          <ButtonLink block size="lg" icon="edit" href={`/market/store/${txt(product, 'store_id')}/product/${productId}`}>{t('عدّل المنتج', 'Edit product')}</ButtonLink>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <Button size="lg" icon="forum" busy={busy} className="basis-full sm:flex-1 sm:basis-auto" onClick={() => void chat()}>{t('كلّمه في التطبيق', 'Chat in the app')}</Button>
            {flag(product, 'whatsapp') && (
              <a className={buttonClass({ variant: 'whatsapp', size: 'lg', className: 'flex-1' })} target="_blank" rel="noopener noreferrer"
                href={whatsappLink(phone, t(`السلام عليكم، شفت "${title}" على موجود فين. لسه متاح؟`, `Hi, I saw "${title}" on Mawgood Fen. Is it still available?`))}>
                <Icon name="chat" size={18} />{t('واتساب', 'WhatsApp')}
              </a>
            )}
            <a href={`tel:${phone}`} className={buttonClass({ variant: 'outline', size: 'lg', className: 'flex-1' })}><Icon name="call" size={18} />{t('اتصل', 'Call')}</a>
          </div>
        )}
        </section>
        <div className="lg:hidden">{about}</div>
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile name="store" size={40} />
            <h3 className="min-w-0 flex-1 text-[17px]">{txt(product, 'store_name')}</h3>
            <Pill tone="success" icon="verifiedFill">{t('موثّق', 'Verified')}</Pill>
          </div>
          <Facts rows={[
            [t('المكان', 'Location'), <bdi key="address">{txt(product, 'address')}</bdi>],
            txt(product, 'opening_hours') && [t('المواعيد', 'Hours'), txt(product, 'opening_hours')],
            rating !== null && [t('التقييم', 'Rating'), f.n(t(`${rating} من 5`, `${rating} / 5`))],
            [t('رقم الموبايل', 'Mobile'), <a key="phone" href={`tel:${phone}`} className="ltr-text text-primary">{phone}</a>],
          ]} />
          {lat !== null && lng !== null && (
            <a href={directionsLink(lat, lng)} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: 'outline', size: 'sm' })}><Icon name="directions" size={18} />{t('افتح المكان على الخريطة', 'Open in maps')}</a>
          )}
        </Card>
        {!flag(product, 'mine') && active && (
          <div className="text-center"><Button variant="ghost" size="sm" icon="flag" onClick={async () => { if ((await report((reason) => market.reportProduct(productId, reason))) !== null) toast(t('البلاغ وصل للإدارة.', 'Report sent to our team.')); }}>{t('بلّغ عن المنتج', 'Report this product')}</Button></div>
        )}
      </div>
    </div>
  );
}
