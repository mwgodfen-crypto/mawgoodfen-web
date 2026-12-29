'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFormat, useProfile } from '@/app/providers';
import { Panel, PartThumb } from '@/components/brand';
import { Dialog, confirm, useReport } from '@/components/dialogs';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Photo, RowsState, useRows } from '@/components/market-ui';
import { PhotoSlots } from '@/components/photo-slots';
import { Page, Protected } from '@/components/shell';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Chip, Choices, Empty, Facts, Field, Group, IconButton, Input, Money, Notice, Pill, Query, RowLink, Textarea, Toggle } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorCode, errorText } from '@/lib/errors';
import { type Format, asciiDigits, decimalMoney, parseMinor } from '@/lib/format';
import * as interaction from '@/lib/interaction';
import * as market from '@/lib/market';
import { type Row, flag, id, num, photos, txt, when } from '@/lib/row';
import { BookingTile } from './bookings';
import { OfferCard, OfferFacts, OfferTools, filterLabel } from './offers';
import { groupIcon } from './products';
import { RequestFacts, RequestTop, requestGrid, vehicleName } from './requests';

/** A page of one store. The server decides who may open it; the name comes from the signed-in account. */
export function StorePage({ store, title, back = `/market/store/${store}`, actions, width, quiet, children }: { store: string; title: string; back?: string; actions?: React.ReactNode; width?: 'reading' | 'form' | 'wide'; quiet?: boolean; children: React.ReactNode }) {
  return <Page title={title} back={back} actions={actions} width={width} quiet={quiet}><Protected icon="store" key={store}>{children}</Protected></Page>;
}
export const useStoreSettings = (store: string) => useQuery({ queryKey: ['store-settings', store], queryFn: () => market.storePreferences(store) });

// Dashboard -----------------------------------------------------------------------------------
type Tab = 'requests' | 'offers' | 'bookings';
export function DashboardScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <StorePage store={store} title={t('لوحة المحل', 'Store dashboard')} back="/profile" quiet><Dashboard store={store} /></StorePage>;
}
const requestFlags: Record<string, [string, string]> = { p_urgent: ['العاجلة', 'Urgent'], p_saved: ['المحفوظة', 'Saved'], p_recent: ['آخر 24 ساعة', 'Last 24 hours'] };
const filterName = (f: Format, key: string, value: unknown) => (requestFlags[key] ? f.n(f.t(...requestFlags[key])) : filterLabel(f, key, value));

function Dashboard({ store }: { store: string }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const settings = useStoreSettings(store);
  const enabled = flag(settings.data, 'enabled');
  const [tab, setTab] = useState<Tab>('requests');
  const [filters, setFilters] = useState<market.Fields>({});
  const [filtering, setFiltering] = useState(false);
  const known = Boolean(settings.data);
  const feed = useRows(['store-feed', store, '{}'], (offset) => market.feed(store, offset), known && enabled);
  const filtered = Object.keys(filters).length > 0;
  const matches = useRows(['store-feed', store, JSON.stringify(filters)], (offset) => market.feed(store, offset, filters), known && enabled && filtered);
  const offers = useRows(['store-offers', store], (offset) => market.storeOffers(store, offset), known);
  const bookings = useRows(['store-bookings', store], (offset) => interaction.reservations(store, offset), known);
  const refresh = () => { for (const name of ['store-settings', 'store-feed', 'store-offers', 'store-bookings']) void queries.invalidateQueries({ queryKey: [name, store] }); };
  const busy = feed.isRefetching || offers.isRefetching || bookings.isRefetching;
  // Waiting customers come first, then requests for more time, then live bookings.
  const reserved = bookings.rows?.filter((h) => txt(h, 'status') === 'reserved') ?? [];
  const task = bookings.rows?.find((h) => txt(h, 'status') === 'pending') ?? reserved.find((h) => num(h, 'extension_hours') !== null)
    // eslint-disable-next-line react-hooks/purity -- refreshed with the list
    ?? reserved.find((h) => txt(h, 'fulfillment') === 'delivery' || (when(h, 'hold_until')?.getTime() ?? 0) > Date.now());
  const counts: Record<Tab, number | null> = { requests: enabled ? feed.data?.pages[0]?.length ?? null : null, offers: offers.data?.pages[0]?.length ?? null, bookings: bookings.data?.pages[0]?.length ?? null };
  const titles: Record<Tab, string> = { requests: t('طلبات العملاء', 'Customer requests'), offers: t('عروض المحل', 'Store offers'), bookings: t('حجوزات المحل', 'Store bookings') };
  const base = `/market/store/${store}`;
  return (
    <Query query={settings}>{(prefs) => {
      const owner = flag(prefs, 'owner');
      const shortcuts: [IconName, string, string][] = [
        ['box', t('منتجاتي', 'Products'), `${base}/products`], ['chat', t('الرسائل', 'Messages'), '/messages'], ['barChart', t('الأداء', 'Insights'), `${base}/insights`],
        ['star', t('التقييمات', 'Reviews'), `/interaction/store/${store}/reviews`], ['trophy', t('الباقات', 'Plans'), `${base}/subscription`],
        ...(owner ? [['settings', t('الإعدادات', 'Settings'), `${base}/settings`] as [IconName, string, string]] : []),
      ];
      return (
        <div className="space-y-6">
          <Header store={store} settings={prefs} counts={counts} tab={tab} onTab={setTab} />
          <nav aria-label={t('إدارة المحل', 'Manage store')} className="grid grid-cols-3 gap-2 lg:hidden">
            {shortcuts.map(([icon, label, href]) => <Link key={href} href={href} className="flex flex-col items-center gap-1.5 rounded-card p-2.5 text-center text-[13px] font-medium press hover:bg-raised"><IconTile name={icon} size={46} />{label}</Link>)}
          </nav>
          {!flag(prefs, 'has_coordinates') && <Notice tone="warning" action={owner && <ButtonLink href={`${base}/settings`} size="sm" variant="outline">{t('إعدادات المحل', 'Store settings')}</ButtonLink>}>{t('حدّد موقع الفرع في إعدادات المحل عشان توصلك طلبات.', 'Set a branch location in store settings to receive requests.')}</Notice>}
          {task && tab !== 'bookings' && <Reminder hold={task} />}
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="me-auto text-[20px]">{titles[tab]}</h2>
            {tab === 'requests' && enabled && <Button variant="outline" size="sm" icon="tune" onClick={() => setFiltering(true)}>{filtered ? n(t(`فلترة (${Object.keys(filters).length})`, `Filter (${Object.keys(filters).length})`)) : t('فلترة', 'Filter')}</Button>}
            <IconButton name="refresh" label={t('تحديث', 'Refresh')} disabled={busy} onClick={refresh} />
          </div>
          {tab === 'requests' && filtered && <div className="flex flex-wrap gap-2">{Object.entries(filters).map(([key, value]) => <Chip key={key} selected onClick={() => setFilters(Object.fromEntries(Object.entries(filters).filter(([k]) => k !== key)))} aria-label={t(`شيل ${filterName(f, key, value)}`, `Remove ${filterName(f, key, value)}`)}>{filterName(f, key, value)}<Icon name="close" size={12} /></Chip>)}</div>}
          {tab === 'requests' && (!enabled ? (
            <Empty icon="pause" title={t('الطلبات متوقفة', 'Requests paused')} action={owner && <ButtonLink href={`${base}/settings`}>{t('إعدادات المحل', 'Store settings')}</ButtonLink>}>{t('الطلبات الجديدة هتظهر هنا لما تفعّل الاستقبال.', 'New requests will appear here when matching resumes.')}</Empty>
          ) : (
            <RowsState query={filtered ? matches : feed} empty={filtered ? <Empty icon="tune" title={t('مفيش طلبات بالفلاتر دي.', 'No requests match those filters.')} action={<Button variant="outline" onClick={() => setFilters({})}>{t('مسح الفلاتر', 'Clear filters')}</Button>} /> : <Empty icon="inbox" title={t('أول ما يوصلك طلب مناسب هتلاقيه هنا.', 'New matching requests will appear here.')} />}>{(rows) => (
              <ul className={`stagger ${requestGrid}`}>{rows.map((row) => <li key={id(row)}><RequestCard request={row} store={store} /></li>)}</ul>
            )}</RowsState>
          ))}
          {tab === 'offers' && <RowsState query={offers} empty={<Empty icon="offer" title={t('العروض اللي بتجهزها أو تبعتها هتظهر هنا.', 'Your drafts and sent offers will appear here.')} />}>{(rows) => <ul className={requestGrid}>{rows.map((row) => <li key={id(row)}><OfferCard offer={row} href={`${base}/request/${txt(row, 'request_id')}`} /></li>)}</ul>}</RowsState>}
          {tab === 'bookings' && <RowsState query={bookings} empty={<Empty icon="event" title={t('هتلاقي حجوزات العملاء هنا.', 'Customer bookings will appear here.')} />}>{(rows) => <ul className={requestGrid}>{rows.map((row) => <li key={id(row)}><BookingTile hold={row} merchant /></li>)}</ul>}</RowsState>}
          {filtering && <FeedFilters value={filters} onClose={() => setFiltering(false)} onApply={(next) => { setFilters(next); setFiltering(false); }} />}
        </div>
      );
    }}</Query>
  );
}

function Header({ store, settings, counts, tab, onTab }: { store: string; settings: Row; counts: Record<Tab, number | null>; tab: Tab; onTab: (tab: Tab) => void }) {
  const { t, n } = useFormat();
  const name = useProfile().data?.stores.find((s) => s.id === store)?.name;
  const enabled = flag(settings, 'enabled');
  const ready = enabled && flag(settings, 'has_coordinates');
  const state = (
    <span className="inline-flex min-h-11 items-center gap-2 text-[14.5px] font-medium"><span aria-hidden className={cn('size-2.5 rounded-full', ready ? 'bg-mint' : 'bg-[#FFC477]')} />{!enabled ? t('الطلبات متوقفة', 'Requests paused') : ready ? t('بتستقبل طلبات', 'Receiving requests') : t('محتاج موقع الفرع', 'Location needed')}</span>
  );
  const tabs: [Tab, IconName, string][] = [['requests', 'inbox', t('محتاج رد', 'Needs a reply')], ['offers', 'offer', t('عروضي', 'My offers')], ['bookings', 'event', t('الحجوزات', 'Bookings')]];
  return (
    <Panel art="onboarding-stores" className="relative">
      <div className="relative p-5 pe-32 sm:p-8 sm:pe-48 lg:px-11 lg:py-14">
        <h2 className="text-[27px] leading-tight sm:text-[34px] lg:text-[44px]"><bdi>{name || t('محلّي', 'My store')}</bdi>{name && <>{'\u00a0'}<Icon name="verifiedFill" size={20} className="inline-block align-middle text-sky" label={t('محل موثّق', 'Verified store')} /></>}</h2>
        {flag(settings, 'owner') ? <Link href={`/market/store/${store}/settings`} className="hover:underline">{state}</Link> : state}
      </div>
      <div role="tablist" aria-label={t('قوايم المحل', 'Store lists')} className="relative grid grid-cols-3 border-t border-white/10 bg-[#0a0d18]/88 backdrop-blur-md">
        {tabs.map(([key, icon, label]) => {
          const count = counts[key];
          return (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => onTab(key)} className={cn('flex flex-col items-center gap-0.5 border-white/15 px-2 py-4 transition-colors hover:bg-white/5 sm:flex-row sm:justify-center sm:gap-3 [&+&]:border-s', tab === key ? 'bg-white/10 text-white' : 'text-on-navy-muted')}>
              <Icon name={icon} size={20} className={tab === key ? 'text-sky' : undefined} />
              <strong className="text-[24px] leading-tight"><span className="ltr-text">{count === null ? '—' : n(count >= 20 ? '20+' : count)}</span></strong>
              <span className="text-[13px] font-medium">{label}</span>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
function Reminder({ hold }: { hold: Row }) {
  const f = useFormat();
  const { t } = f;
  const pending = txt(hold, 'status') === 'pending';
  const extension = num(hold, 'extension_hours') !== null;
  const delivery = txt(hold, 'fulfillment') === 'delivery';
  const until = f.dateTime(when(hold, 'hold_until'));
  const hint = pending ? t('في انتظار تأكيدك', 'Awaiting confirmation') : extension ? t('العميل طلب تمديد الحجز', 'Extension requested') : delivery ? t('متابعة التوصيل', 'Check delivery') : t(`محجوزة لحد ${until}`, `Held until ${until}`);
  return (
    <Link href={`/interaction/reservation/${id(hold)}`} className={cn('flex items-center gap-3 rounded-card px-4 py-3 press [--press:.985] hover:brightness-95', pending || extension ? 'bg-warning-bg text-warning' : 'bg-accent-soft text-primary')}>
      <Icon name={delivery ? 'delivery' : 'event'} />
      <span className="min-w-0 flex-1"><strong className="block truncate text-text"><bdi>{txt(hold, 'product_name')}</bdi></strong><span className="text-[13.5px] font-medium">{hint}</span></span>
      <Icon name="chevronForward" size={16} />
    </Link>
  );
}
function FeedFilters({ value, onClose, onApply }: { value: market.Fields; onClose: () => void; onApply: (next: market.Fields) => void }) {
  const f = useFormat();
  const { t } = f;
  const [choices, setChoices] = useState(value);
  const change = (key: string, next: unknown) => setChoices(({ [key]: _, ...rest }) => (next === null ? rest : { ...rest, [key]: next }));
  const all = '';
  return (
    <Dialog open onClose={onClose} icon="tune" title={t('فلترة الطلبات', 'Filter requests')} footer={<><Button variant="ghost" onClick={() => setChoices({})}>{t('مسح الكل', 'Reset')}</Button><Button onClick={() => onApply(choices)}>{t('عرض النتائج', 'Show results')}</Button></>}>
      <div className="space-y-5">
        <div><h3 className="mb-2 text-[15px]">{t('عرض الطلبات', 'Show requests')}</h3><div className="flex flex-wrap gap-2">{Object.keys(requestFlags).map((key) => <Chip key={key} selected={choices[key] === true} onClick={() => change(key, choices[key] ? null : true)}>{filterName(f, key, null)}</Chip>)}</div></div>
        <div><h3 className="mb-2 text-[15px]">{t('حالة القطعة', 'Part condition')}</h3><Choices label={t('حالة القطعة', 'Part condition')} value={String(choices.p_condition ?? all)} onChange={(v) => change('p_condition', v || null)} options={[[all, t('كل الحالات', 'All conditions')], ...['any', 'new', 'used', 'refurbished'].map((v) => [v, f.choice(v)] as const)]} /></div>
        <div><h3 className="mb-2 text-[15px]">{t('أقصى مسافة', 'Max distance')}</h3><Choices label={t('أقصى مسافة', 'Max distance')} value={Number(choices.p_max_km ?? 0)} onChange={(v) => change('p_max_km', v || null)} options={[[0, t('أي مسافة', 'Any distance')], ...[5, 10, 20, 50].map((v) => [v, f.distance(v, { digits: 0 })] as const)]} /></div>
      </div>
    </Dialog>
  );
}
function RequestCard({ request, store }: { request: Row; store: string }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const [busy, setBusy] = useState(false);
  const saved = flag(request, 'saved_match');
  const distance = num(request, 'distance_km');
  const quantity = num(request, 'quantity') ?? 1;
  const condition = txt(request, 'condition');
  const vehicle = vehicleName(request);
  const photo = photos(request)[0];
  const href = `/market/store/${store}/request/${id(request)}`;
  const toggle = async () => {
    setBusy(true);
    try { await market.saveMatch(id(request), store, !saved); await queries.invalidateQueries({ queryKey: ['store-feed', store] }); } catch (e) { toast(errorText(f, e), { tone: 'danger' }); } finally { setBusy(false); }
  };
  const details: (readonly [IconName, string] | false)[] = [
    [f.area(request), distance !== null && f.distance(distance, { about: true })].some(Boolean) && ['place', [f.area(request), distance !== null && f.distance(distance, { about: true })].filter(Boolean).join(' · ')],
    ['box', n(t(f.count(quantity, { one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' }, ['', '']), `Qty ${quantity}`))],
    condition !== '' && condition !== 'any' && ['factCheck', f.choice(condition)],
  ];
  return (
    <Card as="article" className="lift flex h-full flex-col gap-3">
      <div className="flex items-start gap-3">
        {photo ? <Photo path={photo} className="size-16 flex-none rounded-control" /> : <PartThumb group={txt(request, 'part_group')} size={64}><IconTile name={groupIcon(txt(request, 'part_group'))} size={64} /></PartThumb>}
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px]"><Link href={href} className="after:absolute after:inset-0 after:rounded-card"><bdi>{txt(request, 'title') || t('طلب قطعة غيار', 'Part request')}</bdi></Link></h3>
          {vehicle && <p className="text-[14.5px]"><bdi>{n(vehicle)}</bdi></p>}
        </div>
        <IconButton name={saved ? 'bookmarkFill' : 'bookmark'} active={saved} aria-pressed={saved} label={saved ? t('شيل من المحفوظات', 'Remove saved request') : t('احفظ الطلب', 'Save request')} disabled={busy} onClick={() => void toggle()} className="z-10 -me-2 -mt-2" />
      </div>
      {(flag(request, 'urgent') || flag(request, 'boosted')) && <div className="flex gap-1.5">{flag(request, 'urgent') && <Pill tone="warning" icon="bolt">{t('عاجل', 'Urgent')}</Pill>}{flag(request, 'boosted') && <Pill tone="brand" icon="boostFill">{t('مميّز', 'Featured')}</Pill>}</div>}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-muted">{details.map((d) => d && <li key={d[0]} className="inline-flex items-center gap-1.5"><Icon name={d[0]} size={15} />{d[1]}</li>)}</ul>
      <ButtonLink href={href} variant="tonal" size="sm" end="arrowForward" block className="z-10 mt-auto">{t('جهّز عرض', 'Prepare offer')}</ButtonLink>
    </Card>
  );
}

// One customer request, seen by the store -----------------------------------------------------
export function StoreRequestScreen({ store, request }: { store: string; request: string }) {
  const { t } = useFormat();
  return <StorePage store={store} title={t('طلب العميل', 'Customer request')} quiet><StoreRequest store={store} requestId={request} /></StorePage>;
}
function StoreRequest({ store, requestId }: { store: string; requestId: string }) {
  const f = useFormat();
  const { t } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const report = useReport();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reported, setReported] = useState(false);
  const viewed = useRef(false);
  const query = useQuery({
    queryKey: ['store-request', store, requestId],
    queryFn: async (): Promise<{ request: Row | null; offer: Row | null }> => {
      const offer = (await market.existingOffer(requestId, store)) ?? null;
      try {
        return { request: await market.request(requestId, store), offer };
      } catch (e) {
        // The request closed, but the store may still read the offer it sent.
        if (offer && errorCode(e) === 'MARKET_FORBIDDEN') return { request: null, offer };
        throw e;
      }
    },
  });
  const seen = Boolean(query.data?.request);
  useEffect(() => {
    if (!seen || viewed.current) return;
    viewed.current = true;
    // Counts the store once as having opened the request. Failing to count must not get in the way.
    market.recordView(requestId, store).catch(() => {});
  }, [seen, requestId, store]);
  const refresh = () => { for (const name of ['store-request', 'store-feed', 'store-offers']) void queries.invalidateQueries({ queryKey: [name, store] }); };
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Query query={query}>{({ request, offer }) => {
      const status = txt(offer, 'status');
      const canEdit = request !== null && !['selected', 'declined'].includes(status);
      const saved = flag(request, 'saved_match');
      const reply = async (yes: boolean) => {
        if (await confirm({ title: t('ابعت الرد؟', 'Send reply?'), icon: 'bolt', confirm: t('تأكيد', 'Confirm'), message: yes ? t('القطعة متوفرة دلوقتي', 'Available now') : t('القطعة مش متوفرة', 'Unavailable') })) await run(async () => { await market.stockReply(requestId, store, yes); refresh(); });
      };
      return (
        <div className="space-y-6">
        {request && <RequestTop request={request} merchant />}
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(480px,1.2fr)]">
          <div className="space-y-5 xl:sticky xl:top-20">
            {request ? <RequestFacts request={request} /> : <Notice tone="warning">{t('الطلب مش مفتوح لعروض جديدة.', 'This request is closed to new offers.')}</Notice>}
            {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
            {(request || ['active', 'expired'].includes(status)) && (
              <Group className={busy ? 'pointer-events-none opacity-60' : undefined}>
                {request && <RowLink icon={saved ? 'bookmarkFill' : 'bookmark'} title={saved ? t('شيل من المحفوظات', 'Remove saved request') : t('احفظ الطلب', 'Save request')} onClick={() => void run(async () => { await market.saveMatch(requestId, store, !saved); refresh(); })} />}
                {request && <RowLink icon="visibilityOff" title={t('إخفاء الطلب', 'Ignore request')} onClick={async () => { if (await confirm({ title: t('إخفاء الطلب؟', 'Hide this request?'), icon: 'visibilityOff', confirm: t('تأكيد', 'Confirm'), message: t('هيتشال من طلبات المحل المطابقة.', 'It will be removed from this store’s matched feed.') })) await run(async () => { await market.ignoreRequest(requestId, store); void queries.invalidateQueries({ queryKey: ['store-feed', store] }); router.push(`/market/store/${store}`); }); }} />}
                {request && !reported && <RowLink icon="flag" title={t('بلّغ عن الطلب', 'Report request')} onClick={async () => { if ((await report((reason) => market.report('request', requestId, reason, store))) !== null) { setReported(true); toast(t('البلاغ اتبعت.', 'Report sent.')); } }} />}
                {['active', 'expired'].includes(status) && <RowLink danger icon="undo" title={t('اسحب العرض', 'Withdraw offer')} onClick={async () => { if (await confirm({ title: t('سحب العرض؟', 'Withdraw this offer?'), danger: true, icon: 'undo', confirm: t('تأكيد', 'Confirm'), message: t('العميل مش هيقدر يختار العرض ده.', 'The customer will no longer be able to select it.') })) await run(async () => { await market.offerAction(id(offer), 'withdraw'); refresh(); }); }} />}
              </Group>
            )}
          </div>
          <div className="space-y-5">
            {offer && !canEdit && <OfferFacts offer={offer} whole />}
            {offer && status !== 'draft' && <div className="flex flex-wrap gap-3"><OfferTools offer={offer} merchant /></div>}
            {request && canEdit && flag(request, 'urgent') && (!offer || status === 'draft') && (
              <Card className="space-y-3">
                <div><h2 className="text-[17px]">{t('رد سريع للطلب العاجل', 'Urgent stock reply')}</h2><p className="text-[14px] text-muted">{t('بلّغ العميل بالتوفر. السعر والحجز محتاجين عرض.', 'Send stock status. A quote is still required for booking.')}</p></div>
                <div className="flex flex-wrap gap-2">{[true, false].map((yes) => <Chip key={String(yes)} icon={yes ? 'checkCircle' : 'block'} selected={request.stock_reply === yes} disabled={busy} onClick={() => void reply(yes)}>{yes ? t('متوفر دلوقتي', 'Available now') : t('مش متوفر', 'Unavailable')}</Chip>)}</div>
              </Card>
            )}
            {request && canEdit && <OfferEditor request={request} offer={offer} store={store} onSent={refresh} />}
          </div>
        </div>
        </div>
      );
    }}</Query>
  );
}

const whole = (raw: string) => { const text = asciiDigits(raw.trim()); return /^\d{1,6}$/.test(text) ? Number(text) : null; };
function OfferEditor({ request, offer, store, onSent }: { request: Row; offer: Row | null; store: string; onSent: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const wanted = num(request, 'quantity') ?? 1;
  const receipt = txt(request, 'fulfillment');
  const must = receipt === 'delivery';
  const canDeliver = receipt !== 'pickup' && request.delivery_available !== false;
  const setFee = num(request, 'delivery_fee_minor');
  const live = ['active', 'expired'].includes(txt(offer, 'status'));
  const start = (key: string, fallback: string) => { const value = num(offer, key); return value === null ? fallback : String(value); };
  const money = (key: string, fallback = '') => { const value = num(offer, key); return value === null ? fallback : decimalMoney(value); };
  const specific = (key: string, fallback: string) => txt(offer, key) || (['', 'any'].includes(txt(request, key)) ? fallback : txt(request, key));
  const [form, setForm] = useState({
    title: offer ? txt(offer, 'title') : txt(request, 'title'), fitment: txt(offer, 'fitment', 'unknown'), price: money('price_minor'), quantity: start('quantity', String(wanted)),
    condition: specific('condition', 'new'), originality: specific('originality', 'original'), warranty: start('warranty_days', '0'), availability: start('availability_days', '0'),
    delivery: canDeliver && (must || flag(offer, 'delivery')), fee: money('delivery_minor', '0'), hours: num(offer, 'duration_hours') ?? 24, notes: txt(offer, 'notes'),
  });
  const [slots, setSlots] = useState(() => market.slotsFor(photos(offer)));
  const stored = useRef(photos(offer));
  const [busy, setBusy] = useState<'send' | 'draft' | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<'preview' | 'products' | null>(null);
  const change = (next: Partial<typeof form>) => { setSaved(false); setForm((now) => ({ ...now, ...next })); };
  const between = (raw: string, low: number, high: number) => { const value = whole(raw); return value === null || value < low || value > high ? n(t(`اكتب رقم بين ${low} و${high}.`, `Enter a number from ${low} to ${high}.`)) : undefined; };
  const amount = (raw: string) => (raw.trim() && parseMinor(raw) === null ? t('اكتب مبلغ صحيح.', 'Enter a valid amount.') : undefined);
  const problems = {
    price: amount(form.price), quantity: between(form.quantity, 1, 10_000), warranty: between(form.warranty, 0, 3650), availability: between(form.availability, 0, 365),
    fee: form.delivery && setFee === null ? amount(form.fee) : undefined,
  };
  const valid = !Object.values(problems).some(Boolean);
  const shown = (key: keyof typeof problems) => (tried ? problems[key] : undefined);
  const fields = () => ({
    title: form.title.trim(), price_minor: parseMinor(form.price), fitment: form.fitment, quantity: whole(form.quantity) ?? 1, condition: form.condition, originality: form.originality,
    warranty_days: whole(form.warranty) ?? 0, availability_days: whole(form.availability) ?? 0, delivery: form.delivery, delivery_minor: form.delivery ? setFee ?? parseMinor(form.fee) ?? 0 : 0,
    notes: form.notes.trim(), duration_hours: form.hours,
  });
  const save = async (send: boolean) => {
    setTried(true); setSaved(false); setError(null);
    if (busy || !valid) return;
    if (send) {
      if ((parseMinor(form.price) ?? 0) < 1 || form.title.trim().length < 2 || (whole(form.quantity) ?? 0) < wanted) return setError('incomplete');
      if (!(await confirm({ title: t('إرسال العرض؟', 'Send this offer?'), icon: 'send', confirm: t('تأكيد', 'Confirm'), message: t('العميل هيشوف الأسعار والشروط بعد الإرسال.', 'The customer will see these prices and terms after you send.') }))) return;
    }
    setBusy(send ? 'send' : 'draft');
    try {
      if (!live) {
        // Photos belong to the saved draft, so it comes first.
        const draft = await market.saveOffer(id(request), store, fields(), false);
        const next = await market.syncPhotos(txt(draft, 'upload_prefix'), slots, stored.current);
        stored.current = next.flatMap((slot) => slot?.path ?? []);
        setSlots(next);
      }
      if (send) {
        await market.saveOffer(id(request), store, fields(), true);
        toast(live ? t('العرض اتحدّث.', 'Offer updated.') : t('العرض اتبعت للعميل.', 'Offer sent to the customer.'), { tone: 'success' });
        onSent();
      } else {
        setSaved(true);
        void queries.invalidateQueries({ queryKey: ['store-offers', store] });
      }
    } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const working = busy !== null;
  const pick = (label: string, value: string, options: (readonly [string, string])[], onChange: (value: string) => void) => <div><h3 className="mb-2 text-[14.5px]">{label}</h3><Choices label={label} value={value} disabled={working} options={options} onChange={onChange} /></div>;
  return (
    <Card as="section" className="space-y-5 p-5 sm:p-6">
      <div className="flex items-start gap-3"><IconTile name={live ? 'edit' : 'offer'} size={44} /><div className="min-w-0 flex-1"><h2 className="text-[20px]">{live ? t('تعديل العرض', 'Edit offer') : t('عرض جديد', 'New offer')}</h2><p className="text-[14px] text-muted">{t('العميل هيشوف السعر والحالة والضمان.', 'The buyer will see the price, part condition and warranty.')}</p></div></div>
      {!live && <Button variant="outline" icon="box" disabled={working} onClick={() => setOpen('products')}>{t('اختار من منتجاتي', 'Use my product')}</Button>}
      {pick(t('التوافق مع العربية', 'Fit for this car'), form.fitment, [['unknown', t('لسه ما اتأكدتش', 'Unchecked')], ['confirmed', t('تأكدت إنها مناسبة', 'I verified the fit')], ['details', t('محتاج تفاصيل', 'Need details')]], (fitment) => change({ fitment }))}
      <Field label={t('اسم المنتج', 'Product name')}><Input maxLength={120} disabled={working} value={form.title} onChange={(e) => change({ title: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('سعر الوحدة (ج.م)', 'Unit price in EGP')} error={shown('price')}><Input inputMode="decimal" maxLength={12} disabled={working} value={form.price} onChange={(e) => change({ price: e.target.value })} /></Field>
        <Field label={t('العدد الموجود', 'Number in stock')} error={shown('quantity')}><Input inputMode="numeric" maxLength={5} disabled={working} value={form.quantity} onChange={(e) => change({ quantity: e.target.value })} /></Field>
      </div>
      {pick(t('الحالة', 'Condition'), form.condition, ['new', 'used', 'refurbished'].map((v) => [v, f.choice(v)] as const), (condition) => change({ condition }))}
      {pick(t('الأصلي أو البديل', 'Original or compatible'), form.originality, ['original', 'compatible'].map((v) => [v, f.choice(v)] as const), (originality) => change({ originality }))}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('مدة الضمان بالأيام', 'Warranty in days')} error={shown('warranty')}><Input inputMode="numeric" maxLength={4} disabled={working} value={form.warranty} onChange={(e) => change({ warranty: e.target.value })} /></Field>
        <Field label={t('متاح بعد كام يوم', 'Available after days')} error={shown('availability')}><Input inputMode="numeric" maxLength={3} disabled={working} value={form.availability} onChange={(e) => change({ availability: e.target.value })} /></Field>
      </div>
      {canDeliver && (
        <>
          <Toggle icon="delivery" label={t('توصيل متاح', 'Delivery available')} checked={form.delivery} disabled={working || must} onChange={(delivery) => change({ delivery })} />
          {form.delivery && (setFee !== null ? <Facts rows={[[`${t('رسوم التوصيل', 'Delivery fee')} · ${f.destination(request)}`, f.money(setFee)]]} />
            : <Field label={t('رسوم التوصيل بالجنيه', 'Delivery fee in EGP')} error={shown('fee')}><Input inputMode="decimal" maxLength={12} disabled={working} value={form.fee} onChange={(e) => change({ fee: e.target.value })} /></Field>)}
        </>
      )}
      <div><h3 className="mb-2 text-[14.5px]">{t('صلاحية العرض', 'Offer validity')}</h3><Choices label={t('صلاحية العرض', 'Offer validity')} value={form.hours} disabled={working} options={[12, 24, 48, 72].map((v) => [v, n(t(`${v} ساعة`, `${v} hours`))] as const)} onChange={(hours) => change({ hours })} /></div>
      <Field label={t('التوافق وملاحظات العرض', 'Compatibility and offer notes')} hint={n(`${form.notes.length} / 1200`)}><Textarea rows={3} maxLength={1200} disabled={working} value={form.notes} onChange={(e) => change({ notes: e.target.value })} /></Field>
      {!live && (
        <div><h3 className="mb-2 text-[14.5px]">{t('صور القطعة', 'Part photos')}</h3>
          <PhotoSlots slots={slots} busy={working} onWorking={setPreparing} alt={t('صورة القطعة', 'Part photo')} onError={setError} onAdd={(file) => { setSaved(false); setSlots((now) => { const at = now.findIndex((slot) => !slot); return now.map((slot, i) => (i === at ? { file } : slot)); }); }} onRemove={(index) => { setSaved(false); setSlots((now) => now.map((slot, i) => (i === index ? null : slot))); }} />
        </div>
      )}
      {error !== null && <Notice tone="danger">{error === 'incomplete' ? t('اكتب اسم وسعر صالحين وكمية تكفي الطلب.', 'Enter a name, valid price, and enough stock for the request.') : errorText(f, error)}</Notice>}
      {tried && !valid && <Notice tone="danger">{t('راجع الخانات اللي عليها ملاحظة.', 'Check the highlighted fields.')}</Notice>}
      {saved && <Notice tone="success">{t('العرض اتحفظ ولسه ماتبعتش.', 'Offer draft saved.')}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" icon="send" className="flex-1 basis-52" busy={busy === 'send'} disabled={working || preparing} onClick={() => void save(true)}>{live ? t('حدّث العرض', 'Update offer') : t('ابعث العرض', 'Send offer')}</Button>
        <Button size="lg" variant="outline" icon="visibility" disabled={working} onClick={() => { setTried(true); if (valid) setOpen('preview'); }}>{t('معاينة العرض', 'Check your offer')}</Button>
        {!live && <Button size="lg" variant="ghost" icon="bookmark" busy={busy === 'draft'} disabled={working || preparing} onClick={() => void save(false)}>{t('احفظ كمسودة', 'Save as draft')}</Button>}
      </div>
      {open === 'preview' && (
        <Dialog open onClose={() => setOpen(null)} icon="visibility" title={t('معاينة العرض', 'Offer preview')}>
          <div className="space-y-3 pb-5"><OfferCard href={null} offer={{ ...fields(), status: 'active', requested_quantity: wanted, photos: slots.flatMap((slot) => slot?.path ?? []) }} />
            <Facts rows={[[t('استلام الطلب', 'Pickup or delivery'), f.choice(form.delivery ? 'either' : 'pickup')]]} /></div>
        </Dialog>
      )}
      {open === 'products' && <ProductPicker store={store} onClose={() => setOpen(null)} onPick={(product) => {
        change({ title: txt(product, 'title'), price: decimalMoney(num(product, 'price_minor') ?? 0), condition: txt(product, 'condition', 'new'), originality: txt(product, 'originality', 'original'), fitment: 'unknown' });
        setOpen(null);
        toast(t('راجع الكمية والتوافق والضمان قبل الإرسال', 'Review stock, fit and warranty before sending'));
      }} />}
    </Card>
  );
}
function ProductPicker({ store, onClose, onPick }: { store: string; onClose: () => void; onPick: (product: Row) => void }) {
  const { t } = useFormat();
  const query = useRows(['store-products', store], (offset) => market.storeProducts(store, offset));
  return (
    <Dialog open onClose={onClose} icon="box" title={t('اختار من منتجاتي', 'Use my product')}>
      <div className="pb-5"><RowsState query={query} empty={<Empty icon="bag" title={t('مفيش منتجات مسجلة', 'No products yet')} />}>{(rows) => (
        <ul className="divide-y divide-line">{rows.map((product) => (
          <li key={id(product)}><button type="button" onClick={() => onPick(product)} className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-sunken"><span className="min-w-0 flex-1"><strong className="block truncate font-semibold"><bdi>{txt(product, 'title')}</bdi></strong><span className="text-[13px] text-muted"><bdi>{vehicleName(product)}</bdi></span></span><Money value={num(product, 'price_minor')} className="text-primary" /></button></li>
        ))}</ul>
      )}</RowsState></div>
    </Dialog>
  );
}
