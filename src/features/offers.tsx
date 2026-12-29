'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { type Format } from '@/lib/format';
import { useFormat, useSession } from '@/app/providers';
import { Avatar } from '@/components/brand';
import { Dialog, confirm, useReport } from '@/components/dialogs';
import { Icon, type IconName, type Tone } from '@/components/icon';
import { Gallery, Photo, RowsState, useRows } from '@/components/market-ui';
import { Page, Protected } from '@/components/shell';
import { Subject, SubjectLoading } from '@/components/subject';
import { ShareButton, ShareDialog } from '@/components/share';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Chip, Empty, Facts, Field, Group, IconButton, Input, Money, Notice, Pill, Query, RowLink, Select, StatusPill, Toggle } from '@/components/ui';
import { errorText } from '@/lib/errors';
import { asciiDigits, decimalMoney, parseMinor } from '@/lib/format';
import * as interaction from '@/lib/interaction';
import * as market from '@/lib/market';
import { isId } from '@/lib/paths';
import { type Row, flag, id, num, photos, txt, when } from '@/lib/row';
import { RequestTop, useRequestUpdates, vehicleName } from './requests';

const partsTotal = (o: Row) => { const unit = num(o, 'price_minor'); return unit === null ? null : unit * (num(o, 'requested_quantity') ?? 1); };
/** What the buyer pays: the parts, plus delivery when the store delivers. */
export const offerTotal = (o: Row) => { const parts = partsTotal(o); return parts === null ? null : parts + (flag(o, 'delivery') ? (num(o, 'delivery_minor') ?? 0) : 0); };
const partName = (o: Row) => txt(o, 'title') || txt(o, 'request_title');
export const fitment = (f: Format, o: Row) => ({ confirmed: f.t('المحل أكّد التوافق', 'Fit confirmed by shop'), details: f.t('المحل محتاج تفاصيل', 'Shop needs more details') })[txt(o, 'fitment')] ?? f.t('التوافق لسه مش مؤكد', 'Fit unconfirmed');
const availability = (f: Format, o: Row) => { const days = num(o, 'availability_days'); return days === null ? '—' : days === 0 ? f.t('متاح اليوم', 'Today') : f.n(f.t(`خلال ${days} يوم`, `In ${days} days`)); };
const warranty = (f: Format, o: Row) => f.n(f.t(`${num(o, 'warranty_days') ?? 0} يوم`, `${num(o, 'warranty_days') ?? 0} days`));
const mechanicSummary = (f: Format, offers: Row[]) => [
  f.t('أنهي عرض تنصحني بيه؟', 'Which offer would you recommend?'),
  ...offers.map((o) => [
    partName(o), txt(o, 'store_name'), `${f.n(num(o, 'requested_quantity') ?? 1)} × ${f.money(num(o, 'price_minor'))}`,
    `${f.money(offerTotal(o))} ${flag(o, 'delivery') ? f.t('بالتوصيل', 'delivered') : f.t('استلام', 'pickup')}`,
    f.choice(txt(o, 'condition')), f.choice(txt(o, 'originality')), fitment(f, o), availability(f, o), `${f.t('ضمان', 'Warranty')} ${warranty(f, o)}`,
  ].join(' · ')),
].join('\n');

type Highlight = { icon: IconName; label: string; tone: Tone };
/** Marks an offer only when it is the single best one among those shown. */
function highlights(f: Format, offer: Row, all: Row[]): Highlight[] {
  const live = all.filter((o) => txt(o, 'status') === 'active');
  if (live.length < 2 || txt(offer, 'status') !== 'active') return [];
  const best = (value: (o: Row) => number | null) => {
    const scored = live.flatMap((o) => { const v = value(o); return v === null ? [] : [{ id: id(o), v }]; });
    const low = Math.min(...scored.map((s) => s.v));
    const winners = scored.filter((s) => s.v === low);
    return winners.length === 1 && winners[0]!.id === id(offer);
  };
  return [
    best(offerTotal) && { icon: 'offer', label: f.t('أقل إجمالي', 'Lowest total'), tone: 'success' },
    best((o) => num(o, 'availability_days')) && { icon: 'event', label: f.t('الأسرع توفرًا', 'Soonest available'), tone: 'info' },
    best((o) => -(num(o, 'warranty_days') ?? 0)) && { icon: 'verified', label: f.t('أطول ضمان', 'Longest warranty'), tone: 'success' },
    best((o) => num(o, 'distance_km')) && { icon: 'place', label: f.t('الأقرب ليك', 'Closest'), tone: 'info' },
  ].filter(Boolean) as Highlight[];
}

// Filters -------------------------------------------------------------------------------------
const filterFlags: Record<'p_delivery' | 'p_warranty' | 'p_verified' | 'p_saved', readonly [string, string]> = { p_delivery: ['توصيل متاح', 'Delivery available'], p_warranty: ['بضمان', 'With warranty'], p_verified: ['محلات موثقة', 'Verified stores'], p_saved: ['العروض المحفوظة', 'Saved offers'] };
const isFlag = (key: string): key is keyof typeof filterFlags => key in filterFlags;
export function filtersFrom(params: URLSearchParams): market.Fields {
  const result: market.Fields = {};
  for (const key of ['p_min', 'p_max', 'p_max_km']) {
    const raw = params.get(key) ?? '';
    if (/^\d{1,10}$/.test(raw) && Number(raw) <= (key === 'p_max_km' ? 50 : 1e9)) result[key] = Number(raw);
  }
  const condition = params.get('p_condition');
  if (condition && ['new', 'used', 'refurbished'].includes(condition)) result.p_condition = condition;
  for (const key of Object.keys(filterFlags)) if (params.get(key) === 'true') result[key] = true;
  return result;
}
export function filterLabel(f: Format, key: string, value: unknown) {
  if (key === 'p_min') return f.t(`من ${f.money(value as number)}`, `From ${f.money(value as number)}`);
  if (key === 'p_max') return f.t(`لحد ${f.money(value as number)}`, `Up to ${f.money(value as number)}`);
  if (key === 'p_max_km') return f.t(`لحد ${f.distance(value as number)}`, `Within ${f.distance(value as number)}`);
  return isFlag(key) ? f.t(...filterFlags[key]) : f.choice(String(value));
}
function FilterForm({ value, onApply }: { value: market.Fields; onApply: (next: market.Fields) => void }) {
  const f = useFormat();
  const { t, n } = f;
  const price = (key: string) => (typeof value[key] === 'number' ? decimalMoney(value[key] as number) : '');
  const [low, setLow] = useState(price('p_min'));
  const [high, setHigh] = useState(price('p_max'));
  const [km, setKm] = useState(value.p_max_km === undefined ? '' : String(value.p_max_km));
  const [condition, setCondition] = useState(String(value.p_condition ?? 'any'));
  const [flags, setFlags] = useState<Record<string, boolean>>(Object.fromEntries(Object.keys(filterFlags).map((key) => [key, value[key] === true])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const [min, max] = [parseMinor(low), parseMinor(high)];
    const far = /^\d{1,2}$/.test(asciiDigits(km.trim())) ? Number(asciiDigits(km.trim())) : null;
    const wrong = t('اكتب سعر صحيح.', 'Enter a valid price.');
    const next: Record<string, string> = {
      ...(low.trim() && min === null && { low: wrong }), ...(high.trim() && max === null && { high: wrong }),
      ...(min !== null && max !== null && min > max && { high: t('راجع نطاق السعر.', 'Check the price range.') }),
      ...(km.trim() && (far === null || far < 1 || far > 50) && { km: n(t('اكتب رقم بين 1 و50.', 'Enter a number from 1 to 50.')) }),
    };
    setErrors(next);
    if (Object.keys(next).length) return;
    onApply({ ...(min !== null && { p_min: min }), ...(max !== null && { p_max: max }), ...(far !== null && { p_max_km: far }), ...(condition !== 'any' && { p_condition: condition }), ...Object.fromEntries(Object.entries(flags).filter(([, on]) => on)) });
  };
  return (
    <form noValidate className="space-y-4" onSubmit={apply}>
      <div className="grid grid-cols-2 items-end gap-3"><Field label={t('أقل سعر للوحدة', 'Min unit price')} error={errors.low}><Input inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} /></Field>
      <Field label={t('أعلى سعر للوحدة', 'Max unit price')} error={errors.high}><Input inputMode="decimal" value={high} onChange={(e) => setHigh(e.target.value)} /></Field></div>
      <Field label={t('أقصى مسافة بالكيلومتر', 'Max distance in km')} error={errors.km}><Input inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /></Field>
      <Field label={t('الحالة', 'Condition')}><Select value={condition} onChange={(e) => setCondition(e.target.value)}>{['any', 'new', 'used', 'refurbished'].map((v) => <option key={v} value={v}>{f.choice(v)}</option>)}</Select></Field>
      <div className="space-y-4 lg:space-y-0">{Object.entries(filterFlags).map(([key, label]) => <Toggle key={key} label={t(...label)} checked={flags[key]!} onChange={(on) => setFlags({ ...flags, [key]: on })} />)}</div>
      <div className="flex flex-wrap gap-2"><Button type="submit" className="flex-1 whitespace-nowrap">{t('طبّق التصفية', 'Apply filters')}</Button><Button variant="ghost" onClick={() => onApply({})}>{t('أعد التصفية', 'Reset filters')}</Button></div>
    </form>
  );
}

const sorts: [market.OfferSort, string, string][] = [
  ['total', 'أقل إجمالي', 'Lowest total'], ['price', 'أقل سعر للقطع', 'Lowest parts subtotal'], ['rating', 'الأعلى تقييماً', 'Highest rated'],
  ['distance', 'الأقرب', 'Nearest'], ['availability', 'الأسرع', 'Soonest available'], ['warranty', 'أطول ضمان', 'Longest warranty'],
];
export function OffersScreen({ request }: { request: string }) {
  const { t } = useFormat();
  return <Page title={t('العروض', 'Offers')} back={`/market/request/${request}`} quiet><Protected icon="offer"><Offers request={request} /></Protected></Page>;
}
function Offers({ request }: { request: string }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const params = useSearchParams();
  const filters = filtersFrom(params);
  const active = Object.entries(filters);
  const sort = sorts.find(([key]) => key === params.get('sort'))?.[0] ?? 'total';
  const [picked, setPicked] = useState<string[]>([]);
  const [panel, setPanel] = useState<'filters' | 'compare' | null>(null);
  const base = `/market/request/${request}`;
  const go = (nextFilters: market.Fields, nextSort = sort) => {
    const query = new URLSearchParams({ ...(nextSort !== 'total' && { sort: nextSort }), ...Object.fromEntries(Object.entries(nextFilters).map(([k, v]) => [k, String(v)])) });
    setPanel(null);
    router.replace(`${base}/offers${query.size ? `?${query}` : ''}`, { scroll: false });
  };
  const without = (key: string) => go(Object.fromEntries(active.filter(([k]) => k !== key)));
  const query = useRows(['offers', request, sort, JSON.stringify(filters)], (offset) => market.offers(request, offset, sort, filters));
  const details = useQuery({ queryKey: ['request', request], queryFn: () => market.request(request) });
  useRequestUpdates(request, 'offers', 'request');
  // Kept across sorting and filtering, and refreshed from the list whenever it reloads.
  const known = useRef(new Map<string, Row>());
  for (const row of query.rows ?? []) known.current.set(id(row), row); // eslint-disable-line react-hooks/refs -- a cache that only feeds this render
  const chosen = picked.map((key) => known.current.get(key)).filter((row) => row !== undefined); // eslint-disable-line react-hooks/refs
  const toggle = (key: string) => setPicked((list) => (list.includes(key) ? list.filter((x) => x !== key) : list.length < 3 ? [...list, key] : list));
  const mapQuery = new URLSearchParams(Object.fromEntries(active.map(([k, v]) => [k, String(v)])));
  const cheapest = sort === 'total' && query.rows?.[0] ? offerTotal(query.rows[0]) : null;
  const asked = details.data;
  return (
    <div className="space-y-6">
    {asked ? (
      <RequestTop compact request={asked} lead={n(t('رتّب العروض حسب اللي يهمك، واختار لحد 3 للمقارنة.', 'Sort by what matters to you and select up to three offers to compare.'))}
        facts={[vehicleName(asked) && ['car', n(vehicleName(asked))], cheapest !== null && !active.length && ['payments', t(`أقل إجمالي ${f.money(cheapest)}`, `Lowest total ${f.money(cheapest)}`)]]}
        actions={<><ButtonLink href={`/interaction/request/${request}/map${mapQuery.size ? `?${mapQuery}` : ''}`} variant="navy" icon="map">{t('المحلات على الخريطة', 'Stores on the map')}</ButtonLink><ButtonLink href={base} variant="ghost" className="text-white hover:bg-white/10" icon="box">{t('تفاصيل الطلب', 'Request details')}</ButtonLink></>} />
    ) : details.isPending && <SubjectLoading compact bare />}
    <div className="grid items-start gap-6 xl:grid-cols-[272px_1fr]">
      <Card as="section" className="hidden xl:sticky xl:top-20 xl:block"><h2 className="mb-4 text-[16px]">{t('تصفية العروض', 'Offer filters')}</h2><FilterForm key={params.toString()} value={filters} onApply={(next) => go(next)} /></Card>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2"><Icon name="sort" size={18} className="text-muted" /><span className="sr-only">{t('ترتيب العروض', 'Sort offers')}</span>
            <Select className="h-11 min-w-48" value={sort} onChange={(e) => go(filters, e.target.value as market.OfferSort)}>{sorts.map(([key, ar, en]) => <option key={key} value={key}>{t(ar, en)}</option>)}</Select>
          </label>
          <Button variant="outline" size="sm" icon="tune" className="min-h-11 xl:hidden" onClick={() => setPanel('filters')}>{t('تصفية', 'Filters')}</Button>
          {active.map(([key, value]) => <Chip key={key} selected onClick={() => without(key)} aria-label={t(`شيل ${filterLabel(f, key, value)}`, `Remove ${filterLabel(f, key, value)}`)}>{filterLabel(f, key, value)}<Icon name="close" size={12} /></Chip>)}
        </div>
        <RowsState query={query} empty={<Empty icon="offer" title={t('مفيش عروض مطابقة دلوقتي.', 'No offers match right now.')} action={active.length ? <Button variant="outline" onClick={() => go({})}>{t('امسح الفلاتر', 'Clear filters')}</Button> : <ButtonLink variant="outline" href={base}>{t('راجع تفاصيل الطلب', 'Review request details')}</ButtonLink>} />}>{(rows) => (
          <ul className="stagger grid gap-(--gap) lg:grid-cols-2">
            {rows.map((offer) => (
              <li key={id(offer)}><OfferCard offer={offer} tags={highlights(f, offer, rows)}
                corner={<Chip icon={picked.includes(id(offer)) ? 'check' : 'compare'} selected={picked.includes(id(offer))} disabled={!picked.includes(id(offer)) && picked.length >= 3} onClick={() => toggle(id(offer))}>{t('قارن', 'Compare')}</Chip>}
                footer={flag(offer, 'can_select') && <OfferTools offer={offer} compact />} /></li>
            ))}
          </ul>
        )}</RowsState>
        {picked.length > 0 && (
          <div className="glass sticky bottom-28 z-20 flex flex-wrap items-center gap-2 rounded-card border border-line p-3 shadow-raised lg:bottom-4">
            <span className="min-w-0 flex-1 ps-1 text-[14.5px] font-semibold" aria-live="polite">{f.count(picked.length, { one: 'عرض واحد مختار', two: 'عرضين مختارين', few: 'عروض مختارة', many: 'عرض مختار' }, ['selected', 'selected'])}</span>
            <IconButton name="close" size={16} label={t('امسح الاختيار', 'Clear comparison')} onClick={() => setPicked([])} />
            <Button icon="compare" disabled={picked.length < 2} onClick={() => setPanel('compare')}>{n(t(`قارن (${picked.length}/3)`, `Compare (${picked.length}/3)`))}</Button>
          </div>
        )}
      </div>
      {panel === 'filters' && <Dialog open onClose={() => setPanel(null)} title={t('تصفية العروض', 'Offer filters')} icon="tune"><div className="pb-5"><FilterForm value={filters} onApply={(next) => go(next)} /></div></Dialog>}
      {panel === 'compare' && <Compare offers={chosen} onClose={() => setPanel(null)} />}
    </div>
    </div>
  );
}

function Compare({ offers, onClose }: { offers: Row[]; onClose: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const rows: [string, (o: Row) => React.ReactNode][] = [
    [t('مميزات العرض', 'Highlights'), (o) => { const tags = highlights(f, o, offers); return tags.length ? <span className="flex flex-wrap gap-1">{tags.map((h) => <Pill key={h.label} tone={h.tone} icon={h.icon}>{h.label}</Pill>)}</span> : '—'; }],
    [t('الإجمالي', 'Total'), (o) => <Money value={offerTotal(o)} className="text-[17px] text-primary" />],
    [t('طريقة الاستلام', 'Fulfillment'), (o) => (flag(o, 'delivery') ? t('شامل التوصيل', 'Delivery included') : t('استلام', 'Pickup'))],
    [t('التوافق', 'Fit'), (o) => fitment(f, o)],
    [t('أصلي ولا بديل', 'Originality'), (o) => f.choice(txt(o, 'originality'))],
    [t('سعر الوحدة', 'Unit price'), (o) => f.money(num(o, 'price_minor'))],
    [t('إجمالي القطع', 'Parts subtotal'), (o) => f.money(partsTotal(o))],
    [t('رسوم التوصيل', 'Delivery fee'), (o) => (flag(o, 'delivery') ? f.money(num(o, 'delivery_minor')) : '—')],
    [t('الإجمالي مع التوصيل', 'Total with delivery'), (o) => (flag(o, 'delivery') ? f.money(offerTotal(o)) : '—')],
    [t('المسافة', 'Distance'), (o) => { const km = num(o, 'distance_km'); return km === null ? '—' : f.distance(km); }],
    [t('الحالة', 'Condition'), (o) => f.choice(txt(o, 'condition'))],
    [t('العدد الموجود', 'In stock'), (o) => n(num(o, 'quantity') ?? 0)],
    [t('الضمان بالأيام', 'Warranty days'), (o) => n(num(o, 'warranty_days') ?? 0)],
    [t('موعد التوفر', 'Available in'), (o) => availability(f, o)],
  ];
  return (
    <Dialog open wide onClose={onClose} icon="compare" title={t('قارن العروض', 'Compare offers')} description={t('راجع الأسعار والمواصفات جنب بعض قبل اختيار العرض.', 'Review prices and terms side by side before choosing an offer.')}
      footer={<ShareButton size="md" icon="share" message={mechanicSummary(f, offers)}>{t('اسأل الميكانيكي', 'Ask a mechanic')}</ShareButton>}>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('جدول المقارنة', 'Comparison table')}>
        <table className="w-full border-collapse text-[14px]">
          <thead><tr className="bg-accent-soft"><th scope="col" className="p-3 text-start font-semibold">{t('التفاصيل', 'Details')}</th>{offers.map((o) => <th key={id(o)} scope="col" className="min-w-36 p-3 text-start font-semibold"><Link href={`/market/offer/${id(o)}`} className="text-primary hover:underline"><bdi>{txt(o, 'store_name')}</bdi></Link></th>)}</tr></thead>
          <tbody>{rows.map(([label, value]) => <tr key={label} className="border-b border-line align-top"><th scope="row" className="p-3 text-start font-normal text-muted">{label}</th>{offers.map((o) => <td key={id(o)} className="p-3 font-medium">{value(o)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </Dialog>
  );
}

const Spec = ({ icon, children }: { icon: IconName; children: React.ReactNode }) => <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-1 text-[12.5px] font-medium text-muted"><Icon name={icon} size={14} />{children}</span>;
/** An offer in a list, for the buyer and for the store that sent it. */
export function OfferCard({ offer, href = `/market/offer/${id(offer)}`, tags = [], corner, footer }: { offer: Row; href?: string | null; tags?: Highlight[]; corner?: React.ReactNode; footer?: React.ReactNode }) {
  const f = useFormat();
  const { t, n } = f;
  const [distance, rating, score, count, days] = [num(offer, 'distance_km'), num(offer, 'rating'), num(offer, 'trust_score'), num(offer, 'requested_quantity') ?? 1, num(offer, 'warranty_days') ?? 0];
  const store = txt(offer, 'store_name');
  const part = partName(offer);
  const photo = photos(offer)[0];
  return (
    <Card as="article" className="lift flex h-full flex-col gap-3">
      {tags.length > 0 && <div className="flex flex-wrap gap-1.5">{tags.map((tag) => <Pill key={tag.label} tone={tag.tone} icon={tag.icon}>{tag.label}</Pill>)}</div>}
      <div className="flex items-start gap-3">
        <Avatar name={store || part} size={42} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-[16.5px]">{href === null ? <bdi>{store || part}</bdi> : <Link href={href} className="after:absolute after:inset-0 after:rounded-card"><bdi>{store || part}</bdi></Link>}{flag(offer, 'verified') && <Icon name="verifiedFill" size={16} className="text-info" label={t('محل متوثّق', 'Verified store')} />}{flag(offer, 'saved') && <Icon name="bookmarkFill" size={15} className="text-primary" label={t('محفوظ', 'Saved')} />}</h3>
          {store && part && <p className="truncate text-[13.5px] text-muted"><bdi>{part}</bdi></p>}
        </div>
        {corner && <div className="relative z-10">{corner}</div>}
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <Money value={offerTotal(offer)} className="text-[25px] text-primary" /> <span className="text-[13px] text-muted">{flag(offer, 'delivery') ? t('شامل التوصيل', 'Delivered') : t('إجمالي الاستلام', 'Pickup total')}</span>
          {count > 1 && <p className="text-[13px] text-muted">{n(count)} × {f.money(num(offer, 'price_minor'))}</p>}
        </div>
        {photo && <Photo path={photo} className="size-14 flex-none rounded-control" />}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {num(offer, 'availability_days') !== null && <Spec icon="event">{availability(f, offer)}</Spec>}
        {days > 0 && <Spec icon="shield">{n(t(`ضمان ${days} يوم`, `${days} days warranty`))}</Spec>}
        {txt(offer, 'originality') && <Spec icon="box">{f.choice(txt(offer, 'originality'))}</Spec>}
        {txt(offer, 'condition') && <Spec icon="verified">{f.choice(txt(offer, 'condition'))}</Spec>}
        {distance !== null && <Spec icon="place">{f.distance(distance)}</Spec>}
        {rating !== null && <Spec icon="starFill">{n(rating.toFixed(1))}</Spec>}
        {txt(offer, 'status') !== 'active' && <StatusPill status={txt(offer, 'status')} />}
      </div>
      {(txt(offer, 'fitment') || score !== null) && <p className="text-[13px] text-muted">{[txt(offer, 'fitment') && fitment(f, offer), score !== null && n(t(`ثقة المحل ${score}/100`, `Shop trust ${score}/100`))].filter(Boolean).join(' · ')}</p>}
      {footer && <div className="relative z-10 mt-auto border-t border-line pt-3">{footer}</div>}
    </Card>
  );
}

/** Booking, chat, map and reviews for one offer. */
export function OfferTools({ offer, merchant, compact }: { offer: Row; merchant?: boolean; compact?: boolean }) {
  const f = useFormat();
  const { t } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const offerId = id(offer);
  const [busy, setBusy] = useState<'chat' | 'reserve' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [methods, setMethods] = useState(false);
  const keys = useRef<Record<string, string>>({});
  const booking = useQuery({ queryKey: ['offer-booking', offerId], queryFn: async () => (await interaction.offerReservation(offerId)) ?? null, enabled: !compact && txt(offer, 'status') !== 'draft' });
  if (txt(offer, 'status') === 'draft') return null;
  const wanted = txt(offer, 'request_fulfillment', 'either');
  const options = ([wanted !== 'delivery' && 'pickup', flag(offer, 'delivery') && wanted !== 'pickup' && 'delivery'] as const).filter((v) => v !== false);
  const run = async (kind: 'chat' | 'reserve', work: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind); setError(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const chat = () => run('chat', async () => router.push(`/interaction/chat/${await interaction.openChat(offerId)}`));
  const reserve = async (method: 'pickup' | 'delivery') => {
    setMethods(false);
    const total = (num(offer, 'price_minor') ?? 0) * (num(offer, 'requested_quantity') ?? 1) + (method === 'delivery' ? (num(offer, 'delivery_minor') ?? 0) : 0);
    if (!(await confirm({ title: t('تحجز القطعة؟', 'Reserve this part?'), icon: 'event', confirm: t('تأكيد', 'Confirm'), message: t(`الإجمالي ${f.money(total)}. المحل لازم يؤكد توفر الكمية.`, `Total ${f.money(total)}. The store needs to check they have enough in stock.`) }))) return;
    await run('reserve', async () => {
      // The same key is sent again after a failure, so a retry cannot book twice.
      const booked = await interaction.reserve(offerId, (keys.current[method] ??= crypto.randomUUID()), method, txt(offer, 'updated_at'));
      delete keys.current[method];
      for (const name of ['offer-booking', 'offers', 'offer', 'request', 'requests', 'reservations', 'home-request', 'home-booking']) void queries.invalidateQueries({ queryKey: [name] });
      router.push(`/interaction/reservation/${booked}`);
    });
  };
  const ask = () => (options.length === 1 ? void reserve(options[0]!) : setMethods(true));
  const expires = when(offer, 'expires_at');
  // eslint-disable-next-line react-hooks/purity -- the server decides; this only hides a button that would fail
  const open = flag(offer, 'can_select') || (txt(offer, 'status') === 'selected' && flag(offer, 'verified') && expires !== null && expires.getTime() > Date.now());
  const dialog = methods && (
    <Dialog open onClose={() => setMethods(false)} icon="event" title={t('هتستلم الطلب إزاي؟', 'How will you receive it?')}>
      <div className="grid gap-2 pb-5">{options.map((method) => <Button key={method} variant="outline" size="lg" icon={method === 'delivery' ? 'delivery' : 'store'} className="justify-start" onClick={() => void reserve(method)}>{method === 'delivery' ? t('المحل هيوصّل الطلب', 'Store delivery') : f.choice(method)}</Button>)}</div>
    </Dialog>
  );
  const failure = error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>;
  if (compact) {
    return (
      <div className="space-y-2">{failure}
        <div className="flex flex-wrap gap-1">{options.length > 0 && <Button variant="tonal" size="sm" icon="event" busy={busy === 'reserve'} disabled={busy !== null} onClick={ask}>{t('اطلب حجز', 'Request booking')}</Button>}<Button variant="ghost" size="sm" icon="chat" busy={busy === 'chat'} disabled={busy !== null} onClick={() => void chat()}>{t('راسل المحل', 'Chat')}</Button></div>
        {dialog}
      </div>
    );
  }
  return (
    <>
      {error !== null && <div className="basis-full">{failure}</div>}
      {booking.data ? <ButtonLink href={`/interaction/reservation/${booking.data}`} size="lg" icon="event">{t('شوف الحجز', 'See booking')}</ButtonLink>
        : booking.isError ? <Notice tone="danger" className="basis-full" action={<Button size="sm" variant="ghost" onClick={() => void booking.refetch()}>{t('حاول تاني', 'Try again')}</Button>}>{errorText(f, booking.error)}</Notice>
          : !merchant && open && options.length > 0 && !booking.isPending && <Button size="lg" icon="event" busy={busy === 'reserve'} disabled={busy !== null} onClick={ask}>{t('اطلب حجز القطعة', 'Request a booking')}</Button>}
      <Button variant={merchant ? 'outline' : 'navy'} size="lg" icon="chat" busy={busy === 'chat'} disabled={busy !== null} onClick={() => void chat()}>{merchant ? t('راسل العميل', 'Message customer') : t('راسل المحل', 'Message the store')}</Button>
      {dialog}
    </>
  );
}

/** The part offered, its photo and what it costs in all. */
function OfferTop({ offer, actions }: { offer: Row; actions: React.ReactNode }) {
  const f = useFormat();
  const { t } = f;
  const pictures = photos(offer);
  // The offer does not say what kind of part it is, its request does. Only needed to pick a picture.
  const asked = useQuery({ queryKey: ['request', txt(offer, 'request_id')], queryFn: () => market.request(txt(offer, 'request_id')), enabled: !pictures.length, retry: false });
  const days = num(offer, 'availability_days');
  return (
    <Subject title={partName(offer)} photos={pictures} group={txt(asked.data, 'part_group')} actions={actions}
      lead={<span className="inline-flex items-center gap-1.5"><bdi>{txt(offer, 'store_name')}</bdi>{flag(offer, 'verified') && <Icon name="verifiedFill" size={17} className="text-sky" label={t('محل متوثّق', 'Verified store')} />}</span>}
      status={<StatusPill status={txt(offer, 'status')} />}
      figure={{ label: flag(offer, 'delivery') ? t('الإجمالي مع التوصيل', 'Total with delivery') : t('الإجمالي', 'Total'), value: <Money value={offerTotal(offer)} /> }}
      facts={[['event', days === 0 ? t('متاح اليوم', 'Available today') : availability(f, offer)], (num(offer, 'warranty_days') ?? 0) > 0 && ['shield', t(`ضمان ${warranty(f, offer)}`, `${warranty(f, offer)} warranty`)], ['verified', fitment(f, offer)]]} />
  );
}
export function OfferFacts({ offer, whole }: { offer: Row; /** Nothing above it says the total, the state and the terms. */ whole?: boolean }) {
  const f = useFormat();
  const { t, n } = f;
  const [rating, distance, reviews] = [num(offer, 'rating'), num(offer, 'distance_km'), num(offer, 'review_count') ?? 0];
  const delivery = flag(offer, 'delivery');
  const quantity = num(offer, 'requested_quantity');
  const store = txt(offer, 'store_name');
  return (
    <>
      <Card as="section" className="space-y-5 p-5 sm:p-7">
        {whole ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 text-[22px]"><bdi>{partName(offer)}</bdi></h2><StatusPill status={txt(offer, 'status')} /></div>
            <div><p className="text-[14px] text-muted">{delivery ? t('الإجمالي مع التوصيل', 'Total with delivery') : t('الإجمالي', 'Total')}</p><Money value={offerTotal(offer)} className="text-[34px] font-bold" /></div>
            {photos(offer).length > 0 && <div className="max-w-lg"><Gallery paths={photos(offer)} alt={partName(offer)} /></div>}
          </>
        ) : <h2 className="text-[18px]">{t('تفاصيل السعر والقطعة', 'Price and part')}</h2>}
        <Facts rows={[
          [t('سعر الوحدة', 'Unit price'), `${f.money(num(offer, 'price_minor'))}${quantity ? ` × ${n(quantity)}` : ''}`],
          [t('إجمالي القطع', 'Parts subtotal'), f.money(partsTotal(offer))],
          delivery ? [t('رسوم التوصيل', 'Delivery fee'), f.money(num(offer, 'delivery_minor'))] : [t('استلام الطلب', 'Pickup or delivery'), t('استلام من المحل', 'Pickup')],
          [t('الحالة والنوع', 'Condition'), `${f.choice(txt(offer, 'condition'))} · ${f.choice(txt(offer, 'originality'))}`],
          [t('العدد الموجود', 'In stock'), n(num(offer, 'quantity') ?? 0)],
          whole && [t('الضمان', 'Warranty'), warranty(f, offer)],
          whole && [t('موعد التوفر', 'Availability'), availability(f, offer)],
          whole && [t('التوافق', 'Fit'), fitment(f, offer)],
          when(offer, 'expires_at') && [t('العرض ينتهي', 'Offer expires'), f.dateTime(when(offer, 'expires_at'))],
        ]} />
        {txt(offer, 'notes') && <p dir="auto" className="whitespace-pre-line rounded-control bg-sunken p-3.5 text-[14.5px]">{txt(offer, 'notes')}</p>}
      </Card>
      <Card as="section" className="space-y-3 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <Avatar name={store} size={46} />
          <div className="min-w-0 flex-1"><h3 className="text-[17px]"><bdi>{store}</bdi></h3>{rating !== null && <p className="flex items-center gap-1 text-[13.5px] text-muted"><Icon name="starFill" size={14} className="text-[#E09A00]" />{n(t(`${rating.toFixed(1)} · ${reviews} تقييم`, `${rating.toFixed(1)} · ${reviews} reviews`))}</p>}</div>
          {flag(offer, 'verified') && <Pill tone="info" icon="verifiedFill">{t('محل متوثّق', 'Verified store')}</Pill>}
        </div>
        <Facts rows={[
          distance !== null && [t('المسافة', 'Distance'), f.distance(distance, { about: true, away: true })],
          txt(offer, 'store_address') && [t('العنوان', 'Address'), <bdi key="address">{txt(offer, 'store_address')}</bdi>],
          txt(offer, 'store_hours') && [t('المواعيد', 'Hours'), <bdi key="hours">{txt(offer, 'store_hours')}</bdi>],
        ]} />
        <Trust offer={offer} />
      </Card>
    </>
  );
}
function Trust({ offer }: { offer: Row }) {
  const { t, n } = useFormat();
  const score = num(offer, 'trust_score');
  if (score === null) return null;
  const [reply, accuracy, done] = [num(offer, 'reply_minutes'), num(offer, 'price_accuracy'), num(offer, 'completion_pct')];
  return (
    <details className="group rounded-control bg-sunken px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[14.5px] font-semibold"><Icon name="shield" size={17} className="text-success" /><span className="flex-1">{n(t(`ثقة المحل ${score}/100`, `Shop trust ${score}/100`))}</span><Icon name="expandMore" size={14} className="transition-transform group-open:rotate-180" /></summary>
      <p className="mt-2 text-[13.5px] text-muted">{n(t(`الوقت الوسيط للرد ${reply} دقيقة · دقة السعر ${accuracy}/5 · إتمام الحجوزات ${done}٪. كل عامل له نفس الوزن.`, `Median reply ${reply} min · Price accuracy ${accuracy}/5 · Completion ${done}%. Equally weighted.`))}</p>
    </details>
  );
}

export function OfferScreen({ id: offerId }: { id: string }) {
  const { t } = useFormat();
  return <Page title={t('تفاصيل العرض', 'Offer details')} back="/requests" quiet><Protected icon="offer"><OfferDetails offerId={offerId} /></Protected></Page>;
}
function OfferDetails({ offerId }: { offerId: string }) {
  const query = useQuery({ queryKey: ['offer', offerId], queryFn: () => market.offer(offerId) });
  useRequestUpdates(txt(query.data, 'request_id') || undefined, 'offer', 'offer-booking');
  return <Query query={query} loading={<SubjectLoading />}>{(offer) => <OfferReady offer={offer} />}</Query>;
}
function OfferReady({ offer }: { offer: Row }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const report = useReport();
  const { active } = useSession();
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const saved = flag(offer, 'saved');
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await work(); } catch (e) { setError(e); } finally {
      setBusy(false);
      for (const name of ['offer', 'offers', 'request', 'requests', 'home-request', 'badge']) void queries.invalidateQueries({ queryKey: [name] });
    }
  };
  const select = async () => {
    if (!(await confirm({ title: t('تختار العرض ده؟', 'Choose this offer?'), confirm: t('تأكيد', 'Confirm'), icon: 'check', message: t('البحث هيقف. اختيار العرض مش حجز. عشان تحجز ابعت طلب حجز واستنى تأكيد المحل.', 'New offers will stop. This does not reserve the part. Request a booking and wait for the shop to confirm.') }))) return;
    await run(() => market.requestAction(txt(offer, 'request_id'), 'select', { offer: id(offer), version: txt(offer, 'updated_at') }));
  };
  const decline = async () => {
    if (await confirm({ title: t('رفض العرض؟', 'Decline this offer?'), message: t('العرض مش هيبقى متاح للاختيار.', 'You will not be able to choose this offer again.'), confirm: t('تأكيد', 'Confirm'), danger: true, icon: 'close' })) await run(() => market.offerAction(id(offer), 'decline'));
  };
  const total = offerTotal(offer);
  const store = txt(offer, 'store_id');
  if (!active) return null;
  return (
    <div className="space-y-6">
    <OfferTop offer={offer} actions={<OfferTools offer={offer} />} />
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
      <div className="space-y-6"><OfferFacts offer={offer} /></div>
      <div className="space-y-4 lg:sticky lg:top-20">
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        {flag(offer, 'can_select') && <Button variant="outline" size="lg" block icon="check" busy={busy} onClick={() => void select()}>{[t('اختار من غير حجز', 'Choose offer only'), total !== null && f.money(total)].filter(Boolean).join(' · ')}</Button>}
        <Group className={busy ? 'pointer-events-none opacity-60' : undefined}>
          <RowLink icon="place" title={t('موقع المحل', 'Store location')} href={`/interaction/location/${id(offer)}`} />
          {isId(store) && <RowLink icon="star" title={t('تقييمات المحل', 'Store reviews')} href={`/interaction/store/${store}/reviews`} />}
          <RowLink icon="share" title={t('اسأل الميكانيكي', 'Ask a mechanic')} onClick={() => setAsking(true)} />
          <RowLink icon={saved ? 'bookmarkFill' : 'bookmark'} title={saved ? t('شيل من المحفوظات', 'Remove from saved') : t('احفظ العرض', 'Save offer')} onClick={() => void run(() => market.offerAction(id(offer), saved ? 'unsave' : 'save'))} />
          {!reported && <RowLink icon="flag" title={t('بلّغ عن العرض', 'Report offer')} onClick={async () => { if ((await report((reason) => market.report('offer', id(offer), reason))) !== null) { setReported(true); toast(t('البلاغ اتبعت.', 'Report sent.')); } }} />}
          {flag(offer, 'can_select') && <RowLink danger icon="close" title={t('ارفض العرض', 'Decline offer')} onClick={() => void decline()} />}
        </Group>
        {asking && <ShareDialog message={mechanicSummary(f, [offer])} onClose={() => setAsking(false)} />}
      </div>
    </div>
    </div>
  );
}
